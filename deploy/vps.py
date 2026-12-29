#!/usr/bin/env python3
"""
Deploy unificado — único entrypoint: `python3 deploy/vps.py`.

No PC: subir, push, env, sync, status (SSH).
Na VPS: `remote <comando>` executa deploy/remote.sh (bootstrap, build, git-sync, …).

Uso: python3 deploy/vps.py subir | push | env | remote deploy
"""
from __future__ import annotations

import sys
from pathlib import Path

_DEPLOY = Path(__file__).resolve().parent
ROOT = _DEPLOY.parent
DEPLOY_ENV_FILE = ROOT / ".env.deploy"

import argparse
import base64
import getpass
import os
import re
import secrets as secrets_mod
import shlex
import shutil
import subprocess
import time
from urllib.parse import quote

DEPLOY = _DEPLOY

LOCAL_ONLY_KEYS = frozenset(
    {
        "VPS_HOST",
        "VPS_USER",
        "VPS_PASSWORD",
        "VPS_APP_DIR",
        "STANDBY_HOST",
        "STANDBY_USER",
        "STANDBY_PASSWORD",
    }
)


def parse_env_text(text: str) -> dict[str, str]:
    env: dict[str, str] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        env[key.strip()] = value.strip().strip("'").strip('"')
    return env


_DEPLOY_ENV_OVERRIDE_KEYS = (
    "VPS_HOST",
    "VPS_USER",
    "VPS_PASSWORD",
    "VPS_APP_DIR",
    "DOMAIN",
    "STANDBY_HOST",
    "STANDBY_USER",
    "STANDBY_PASSWORD",
)


def read_ssh_password_from_deploy_file() -> str | None:
    """Lê VPS_PASSWORD do arquivo — só para `--use-secrets` / CI; o fluxo normal pergunta."""
    if not DEPLOY_ENV_FILE.is_file():
        return None
    value = (parse_env_text(DEPLOY_ENV_FILE.read_text(encoding="utf-8")).get("VPS_PASSWORD") or "").strip()
    return value or None


def stash_ssh_password(password: str) -> None:
    os.environ["VPS_PASSWORD"] = password.strip()


def ensure_ssh_password(
    *,
    cli_password: str | None = None,
    use_secrets_from_file: bool = False,
) -> str:
    """Senha SSH para a sessão: CLI → variável de ambiente → arquivo (--use-secrets) → pergunta."""
    if cli_password:
        stash_ssh_password(cli_password)
        return cli_password.strip()
    env_pw = (os.environ.get("VPS_PASSWORD") or "").strip()
    if env_pw:
        return env_pw
    if use_secrets_from_file:
        file_pw = read_ssh_password_from_deploy_file()
        if file_pw:
            stash_ssh_password(file_pw)
            return file_pw
    prompted = ask("Senha SSH (root)", secret=True)
    stash_ssh_password(prompted)
    return prompted


def load_deploy_env(*, path: Path | None = None) -> dict[str, str]:
    """Variáveis para subir/push/env/status — fonte: `.env.deploy` na raiz (não o `.env` local)."""
    source = path or DEPLOY_ENV_FILE
    env: dict[str, str] = {}
    if source.is_file():
        parsed = parse_env_text(source.read_text(encoding="utf-8"))
        parsed.pop("VPS_PASSWORD", None)
        env.update(parsed)
    for k in _DEPLOY_ENV_OVERRIDE_KEYS:
        if os.environ.get(k):
            env[k] = os.environ[k]
    return env


def require_deploy_env_file() -> None:
    if not DEPLOY_ENV_FILE.is_file():
        die(
            f"Arquivo ausente: {DEPLOY_ENV_FILE}\n"
            f"  cp .env.deploy.example {DEPLOY_ENV_FILE}\n"
            "  (cole o .env de produção da VPS + VPS_HOST; senha SSH é perguntada na hora)\n"
            "O `.env` da raiz é só para desenvolvimento local — o deploy não o altera."
        )


def env_pairs_from_text(text: str, *, label: str = "entrada") -> list[tuple[str, str]]:
    """KEY=VALUE limpos: sem comentários, sem chaves só locais (VPS_*/standby)."""
    pairs: list[tuple[str, str]] = []
    for key, value in parse_env_text(text).items():
        if key in LOCAL_ONLY_KEYS:
            continue
        pairs.append((key, value))
    if not pairs:
        die(f"Nenhuma variável para enviar ({label})")
    return pairs


def postgres_database_url(env: dict[str, str]) -> str | None:
    pg_pass = (env.get("POSTGRES_PASSWORD") or "").strip()
    if not pg_pass:
        return None
    db_user = env.get("POSTGRES_USER") or DEFAULT_DB_USER
    db_name = env.get("POSTGRES_DB") or DEFAULT_DB_NAME
    return (
        f"postgresql://{quote(db_user, safe='')}:{quote(pg_pass, safe='')}"
        f"@127.0.0.1:5432/{db_name}"
    )


def env_pairs_for_vps(path: Path | None = None) -> list[tuple[str, str]]:
    source = path or DEPLOY_ENV_FILE
    if not source.is_file():
        die(f"Arquivo env ausente: {source}")
    pairs = env_pairs_from_text(source.read_text(encoding="utf-8"), label=str(source))
    merged = dict(pairs)
    expected = postgres_database_url(merged)
    if expected:
        merged["DATABASE_URL"] = expected
    seen: set[str] = set()
    ordered: list[tuple[str, str]] = []
    for key, _ in pairs:
        if key not in merged:
            continue
        ordered.append((key, merged[key]))
        seen.add(key)
    for key, value in merged.items():
        if key not in seen:
            ordered.append((key, value))
    return ordered


def shell_quote_env_value(value: str) -> str:
    """Aspas simples para `source .env` em bash com `set -u` ($ e ! literais)."""
    return "'" + value.replace("'", "'\"'\"'") + "'"


def env_line_for_shell(key: str, value: str) -> str:
    return f"{key}={shell_quote_env_value(value)}"


def env_bytes_from_pairs(pairs: list[tuple[str, str]]) -> bytes:
    return (
        "\n".join(env_line_for_shell(key, value) for key, value in pairs) + "\n"
    ).encode("utf-8")


def env_bytes_for_vps(path: Path | None = None) -> bytes:
    return env_bytes_from_pairs(env_pairs_for_vps(path))


def _import_paramiko():
    try:
        import paramiko  # type: ignore
    except ImportError:
        print(
            "Pacote paramiko ausente. Instale: py -m pip install paramiko",
            file=sys.stderr,
        )
        raise SystemExit(2) from None
    return paramiko


def _stream_ssh_channel(channel, *, deadline: float) -> None:
    """Espelha stdout/stderr do canal SSH enquanto o comando roda (bootstrap/deploy longos)."""
    import select

    while True:
        if channel.exit_status_ready():
            break
        if time.time() > deadline:
            channel.close()
            print("\n[vps_ssh] timeout", file=sys.stderr)
            raise TimeoutError
        r, _, _ = select.select([channel], [], [], 0.25)
        if channel not in r:
            continue
        if channel.recv_ready():
            chunk = channel.recv(8192)
            if chunk:
                sys.stdout.buffer.write(chunk)
                sys.stdout.buffer.flush()
        if channel.recv_stderr_ready():
            chunk = channel.recv_stderr(8192)
            if chunk:
                sys.stderr.buffer.write(chunk)
                sys.stderr.buffer.flush()
    while channel.recv_ready():
        chunk = channel.recv(8192)
        if chunk:
            sys.stdout.buffer.write(chunk)
            sys.stdout.buffer.flush()
    while channel.recv_stderr_ready():
        chunk = channel.recv_stderr(8192)
        if chunk:
            sys.stderr.buffer.write(chunk)
            sys.stderr.buffer.flush()


def run_ssh_paramiko(
    command: str,
    *,
    host: str,
    user: str,
    password: str,
    timeout: int = 3600,
) -> int:
    paramiko = _import_paramiko()
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        hostname=host,
        username=user,
        password=password,
        timeout=60,
        allow_agent=False,
        look_for_keys=False,
    )
    try:
        _, stdout, stderr = client.exec_command(command, timeout=timeout)
        channel = stdout.channel
        try:
            _stream_ssh_channel(channel, deadline=time.time() + timeout)
        except TimeoutError:
            return 124
        return channel.recv_exit_status()
    finally:
        client.close()


def _drain_and_wait(pid: int, fd: int) -> int:
    import select

    time.sleep(0.15)
    while True:
        r, _, _ = select.select([fd], [], [], 0.2)
        if fd not in r:
            break
        try:
            chunk = os.read(fd, 8192)
        except OSError:
            break
        if not chunk:
            break
        sys.stdout.buffer.write(chunk)
        sys.stdout.buffer.flush()
    try:
        _wpid, status = os.waitpid(pid, 0)
    except ChildProcessError:
        return 0
    if os.WIFEXITED(status):
        return os.WEXITSTATUS(status)
    return 1


def _run_with_password(argv: list[str], password: str, timeout: int) -> int:
    import pty
    import select

    pid, fd = pty.fork()
    if pid == 0:
        os.execvp(argv[0], argv)

    buf = b""
    sent = False
    deadline = time.time() + timeout
    while time.time() < deadline:
        r, _, _ = select.select([fd], [], [], 1.0)
        if fd in r:
            try:
                chunk = os.read(fd, 8192)
            except OSError:
                return _drain_and_wait(pid, fd)
            if not chunk:
                return _drain_and_wait(pid, fd)
            buf += chunk
            sys.stdout.buffer.write(chunk)
            sys.stdout.buffer.flush()
            if (not sent) and b"password:" in buf.lower():
                os.write(fd, (password + "\n").encode())
                sent = True
                buf = b""
        try:
            wpid, status = os.waitpid(pid, os.WNOHANG)
            if wpid:
                time.sleep(0.15)
                while True:
                    r, _, _ = select.select([fd], [], [], 0.2)
                    if fd not in r:
                        break
                    try:
                        chunk = os.read(fd, 8192)
                    except OSError:
                        break
                    if not chunk:
                        break
                    sys.stdout.buffer.write(chunk)
                if os.WIFEXITED(status):
                    return os.WEXITSTATUS(status)
                return 1
        except ChildProcessError:
            return 0
    try:
        os.kill(pid, 9)
        os.waitpid(pid, 0)
    except Exception:
        pass
    print("\n[vps_ssh] timeout", file=sys.stderr)
    return 124


def run_ssh_pty(
    command: str,
    *,
    host: str | None = None,
    user: str | None = None,
    password: str | None = None,
    timeout: int = 3600,
) -> int:
    secrets = load_deploy_env()
    host = host or secrets.get("VPS_HOST")
    user = user or secrets.get("VPS_USER", "root")
    password = password or secrets.get("VPS_PASSWORD")
    if not host or not password:
        print(
            f"Defina VPS_HOST em {DEPLOY_ENV_FILE}; a senha SSH é pedida antes do deploy.",
            file=sys.stderr,
        )
        return 2
    argv = [
        "ssh",
        "-o",
        "StrictHostKeyChecking=accept-new",
        "-o",
        "PreferredAuthentications=password",
        "-o",
        "PubkeyAuthentication=no",
        "-o",
        "ServerAliveInterval=30",
        f"{user}@{host}",
        command,
    ]
    return _run_with_password(argv, password, timeout)


def use_paramiko_transport() -> bool:
    """Paramiko evita vários prompts de senha do OpenSSH e ainda mostra saída em tempo real."""
    if os.environ.get("DEPLOY_SSH_OPENSSH", "").strip().lower() in ("1", "true", "yes"):
        return False
    return True


def run_ssh(
    command: str,
    *,
    host: str | None = None,
    user: str | None = None,
    password: str | None = None,
    timeout: int = 3600,
) -> int:
    secrets = load_deploy_env()
    host = host or secrets.get("VPS_HOST")
    user = user or secrets.get("VPS_USER", "root")
    password = password or secrets.get("VPS_PASSWORD")
    if not host or not password:
        print(
            f"Defina VPS_HOST em {DEPLOY_ENV_FILE} ou export VPS_PASSWORD após digitar a senha.",
            file=sys.stderr,
        )
        return 2
    if use_paramiko_transport():
        return run_ssh_paramiko(command, host=host, user=user, password=password, timeout=timeout)
    return run_ssh_pty(command, host=host, user=user, password=password, timeout=timeout)


def remote_sh_path() -> Path:
    return DEPLOY / "remote.sh"


def run_remote_sh_on_host(
    app_dir: str,
    subcmd: str,
    *,
    extra_env: dict[str, str] | None = None,
    host: str | None = None,
    user: str | None = None,
    password: str | None = None,
) -> int:
    """Executa remote.sh na VPS via SSH (funciona antes do primeiro git clone)."""
    script = remote_sh_path()
    if not script.is_file():
        die(f"falta {script}")
    payload = base64.b64encode(script.read_bytes()).decode()
    exports = [f"APP_DIR={shlex.quote(app_dir)}"]
    if extra_env:
        for key, value in extra_env.items():
            exports.append(f"{key}={shlex.quote(value)}")
    cmd = (
        " ".join(exports)
        + " "
        + f"bash -c {shlex.quote(f'echo {payload} | base64 -d | bash -s {subcmd}')}"
    )
    return run_ssh(cmd, host=host, user=user, password=password)


def ensure_vps_prereqs(
    *,
    host: str | None = None,
    user: str | None = None,
    password: str | None = None,
) -> None:
    """Git + Python3 mínimos para o primeiro git-sync em VPS zerada (Ubuntu/Debian)."""
    cmd = (
        "export DEBIAN_FRONTEND=noninteractive; "
        "if command -v apt-get >/dev/null 2>&1; then "
        "command -v git >/dev/null && command -v python3 >/dev/null || "
        "(apt-get update -y && apt-get install -y git python3 ca-certificates curl); "
        "else echo 'WARN: sem apt-get — instale git e python3 manualmente' >&2; "
        "fi; "
        "command -v git >/dev/null && command -v python3 >/dev/null"
    )
    if run_ssh(cmd, host=host, user=user, password=password) != 0:
        die("VPS precisa de git e python3 antes do primeiro deploy")


def rewrite_env_file(path: Path, values: dict[str, str]) -> None:
    merged = parse_env_text(path.read_text(encoding="utf-8")) if path.is_file() else {}
    merged.update(values)
    path.write_text(
        "\n".join(env_line_for_shell(key, value) for key, value in merged.items()) + "\n",
        encoding="utf-8",
    )
    path.chmod(0o600)


def sync_database_url_in_deploy_env() -> bool:
    """Alinha DATABASE_URL a POSTGRES_* em `.env.deploy` antes do upload para a VPS."""
    if not DEPLOY_ENV_FILE.is_file():
        return False
    current = load_deploy_env()
    expected_db_url = postgres_database_url(current)
    if not expected_db_url:
        return False
    if (current.get("DATABASE_URL") or "").strip() == expected_db_url:
        return False
    rewrite_env_file(DEPLOY_ENV_FILE, {"DATABASE_URL": expected_db_url})
    return True


DEFAULT_USER = "root"
DEFAULT_DOMAIN = "danieljorgeadv.com"
DEFAULT_APP_DIR = "/opt/cobranca-condominial"
DEFAULT_DB_NAME = "cobranca_condominial"
DEFAULT_DB_USER = "cobranca"
DEFAULT_REMOTE_HTTPS = "https://github.com/prestei/cobranca-condominial.git"
def die(msg: str, code: int = 1) -> None:
    print(f"\nERROR: {msg}", file=sys.stderr)
    raise SystemExit(code)


def ssh_to_https(url: str) -> str:
    u = url.strip()
    m = re.match(r"git@([^:]+):(.+)$", u)
    if m:
        host, path = m.groups()
        if host != "github.com" and "github.com" in host:
            host = "github.com"
        if not path.endswith(".git"):
            path = f"{path}.git"
        return f"https://{host}/{path}"
    m = re.match(r"^\S+:([^/]+/.+)$", u)
    if m and not u.startswith(("http://", "https://", "git://", "ssh://")):
        path = m.group(1)
        if not path.endswith(".git"):
            path = f"{path}.git"
        return f"https://github.com/{path}"
    return u


def remote_clone_url(remote_url: str) -> str:
    return ssh_to_https(remote_url)


def git_origin_url() -> str:
    try:
        return subprocess.check_output(
            ["git", "remote", "get-url", "origin"],
            cwd=ROOT,
            text=True,
            stderr=subprocess.DEVNULL,
        ).strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return DEFAULT_REMOTE_HTTPS


def git_default_branch() -> str:
    try:
        return subprocess.check_output(
            ["git", "branch", "--show-current"],
            cwd=ROOT,
            text=True,
        ).strip() or "main"
    except (subprocess.CalledProcessError, FileNotFoundError):
        return "main"


def resolve_remote_url(secrets: dict[str, str]) -> str:
    custom = secrets.get("DEPLOY_GIT_URL", "").strip()
    return custom or git_origin_url()


def resolve_subir_git() -> tuple[str, str]:
    """Origem do clone na VPS (branch main ou atual); não exige working tree limpa."""
    secrets = load_deploy_env()
    branch = (secrets.get("DEPLOY_BRANCH") or git_default_branch() or "main").strip()
    return resolve_remote_url(secrets), branch


def _coerce_subir_argv(argv: list[str]) -> list[str]:
    if len(argv) >= 3 and not argv[0].startswith("-"):
        host, password, domain = argv[0], argv[1], argv[2]
        return ["--host", host, "--password", password, "--domain", domain, *argv[3:]]
    return argv


def preflight_deploy(*, strict_clean: bool = True) -> tuple[str, str]:
    if not (ROOT / ".git").is_dir():
        die("Este diretório não é um repositório git.")

    dirty = subprocess.run(
        ["git", "status", "--porcelain"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    if strict_clean and dirty:
        die("Há alterações locais sem commit. Faça commit antes do deploy.")

    branch = git_default_branch()
    subprocess.run(["git", "fetch", "origin", branch], cwd=ROOT, check=True)
    local = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    try:
        remote = subprocess.check_output(
            ["git", "rev-parse", f"origin/{branch}"],
            cwd=ROOT,
            text=True,
        ).strip()
    except subprocess.CalledProcessError:
        die(f"Branch origin/{branch} não encontrada. Rode git push origin {branch}.")

    unpushed = subprocess.run(
        ["git", "rev-list", f"origin/{branch}..HEAD"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    if unpushed:
        die(
            f"O commit local ({local[:7]}) ainda não está no origin. "
            f"Rode: git push origin {branch}"
        )

    if local != remote:
        die(
            f"HEAD local ({local[:7]}) difere de origin/{branch} ({remote[:7]}). "
            "Faça git pull ou git push até alinhar."
        )

    return resolve_remote_url(load_deploy_env()), branch


def remote_on_vps_command(
    app_dir: str, subcmd: str, *, extra_env: dict[str, str] | None = None
) -> str:
    parts = [f"APP_DIR={shlex.quote(app_dir)}"]
    if extra_env:
        for k, v in extra_env.items():
            parts.append(f"{k}={shlex.quote(v)}")
    prefix = " ".join(parts)
    script = f"{app_dir}/deploy/vps.py"
    return f"{prefix} python3 {shlex.quote(script)} remote {shlex.quote(subcmd)}"


def remote_git_sync_command(
    *,
    app_dir: str,
    remote_url: str,
    branch: str,
    github_token: str | None,
) -> str:
    env: dict[str, str] = {"DEPLOY_BRANCH": branch, "REMOTE_URL": remote_url}
    if github_token:
        env["GITHUB_DEPLOY_TOKEN"] = github_token
    return remote_on_vps_command(app_dir, "git-sync", extra_env=env)


def git_sync_on_host(
    app_dir: str,
    remote_url: str,
    branch: str,
    github_token: str | None,
    *,
    host: str | None = None,
    user: str | None = None,
    password: str | None = None,
) -> None:
    env: dict[str, str] = {
        "DEPLOY_BRANCH": branch,
        "REMOTE_URL": remote_clone_url(remote_url),
    }
    if github_token:
        env["GITHUB_DEPLOY_TOKEN"] = github_token
    probe = f"test -f {shlex.quote(app_dir)}/deploy/vps.py"
    if run_ssh(probe, host=host, user=user, password=password) == 0:
        code = run_ssh(
            remote_git_sync_command(
                app_dir=app_dir,
                remote_url=remote_url,
                branch=branch,
                github_token=github_token,
            ),
            host=host,
            user=user,
            password=password,
        )
    else:
        code = run_remote_sh_on_host(
            app_dir,
            "git-sync",
            extra_env=env,
            host=host,
            user=user,
            password=password,
        )
    if code != 0:
        die(f"git sync falhou (exit {code})")




def cmd_remote(argv: list[str]) -> int:
    if not argv:
        die(
            "remote: bootstrap | deploy | git-sync | sync-env | auto-pull | "
            "reset | zerar-banco | install-timer"
        )
    script = remote_sh_path()
    if not script.is_file():
        die(f"falta {script}")
    with script.open(encoding="utf-8") as remote_script:
        return subprocess.call(
            ["/bin/bash", "-s", argv[0], *argv[1:]],
            stdin=remote_script,
        )


def normalize_domain(domain_raw: str) -> str:
    domain = domain_raw.strip().lower()
    for prefix in ("https://", "http://"):
        if domain.startswith(prefix):
            domain = domain[len(prefix) :]
    domain = domain.split("/")[0].split(":")[0]
    if domain.startswith("www."):
        domain = domain[4:]
    if not domain or "." not in domain:
        die("Domínio inválido. Ex.: meuescritorio.com.br")
    return domain


def banner() -> None:
    print()
    print("╔══════════════════════════════════════════════════════════╗")
    print("║        Cobrança condominial — subir VPS                    ║")
    print("╚══════════════════════════════════════════════════════════╝")
    print()
    print("Informe: IP da VPS e domínio (a senha SSH é digitada na hora, sem gravar no arquivo).")
    print(f"Usa {DEPLOY_ENV_FILE.name} na raiz (não altera o `.env` local de desenvolvimento).")
    print("Antes de rodar, aponte no registrador: DNS A do domínio (e www) → IP da VPS.")
    print("Uso rápido: npm run subir   (ou: py deploy/vps.py subir IP SENHA dominio.com.br)")
    print()


def ask(label: str, *, default: str | None = None, secret: bool = False) -> str:
    suffix = f" [{default}]" if default else ""
    prompt = f"{label}{suffix}: "
    while True:
        raw = getpass.getpass(prompt) if secret else input(prompt)
        value = raw.strip()
        if not value and default is not None:
            return default
        if value:
            return value
        print("  Valor obrigatório.")


def ensure_local_tools() -> None:
    if use_paramiko_transport():
        try:
            import paramiko  # noqa: F401
        except ImportError:
            print("Instalando paramiko…")
            code = subprocess.call(
                [sys.executable, "-m", "pip", "install", "-q", "paramiko"],
            )
            if code != 0:
                die(f"Falha ao instalar paramiko. Rode: {sys.executable} -m pip install paramiko")
    for bin_name in ("python3", "ssh-keyscan"):
        if shutil.which(bin_name) is None:
            die(f"Ferramenta local ausente: {bin_name}")
    if not use_paramiko_transport() and shutil.which("ssh") is None:
        die("Ferramenta local ausente: ssh (ou use paramiko: não defina DEPLOY_SSH_OPENSSH=1)")


def prepare_local_env_for_subir(
    *,
    host: str,
    password: str,
    domain: str,
    app_dir: str,
    user: str = DEFAULT_USER,
) -> None:
    """Atualiza `.env.deploy`: VPS_*, domínio e preenche só chaves obrigatórias ausentes."""
    current = load_deploy_env()
    updates: dict[str, str] = {
        "VPS_HOST": host,
        "VPS_USER": user,
        "VPS_APP_DIR": app_dir,
        "DOMAIN": domain,
        "ACME_EMAIL": f"admin@{domain}",
        "NODE_ENV": "production",
        "TZ": current.get("TZ") or "America/Bahia",
    }

    db_password = (current.get("POSTGRES_PASSWORD") or "").strip()
    if not db_password:
        db_password = secrets_mod.token_urlsafe(24)
        updates["POSTGRES_PASSWORD"] = db_password
        updates["POSTGRES_DB"] = current.get("POSTGRES_DB") or DEFAULT_DB_NAME
        updates["POSTGRES_USER"] = current.get("POSTGRES_USER") or DEFAULT_DB_USER

    if not (current.get("DATABASE_URL") or "").strip():
        db_user = updates.get("POSTGRES_USER") or current.get("POSTGRES_USER") or DEFAULT_DB_USER
        db_name = updates.get("POSTGRES_DB") or current.get("POSTGRES_DB") or DEFAULT_DB_NAME
        db_pass = updates.get("POSTGRES_PASSWORD") or db_password
        updates["DATABASE_URL"] = (
            f"postgresql://{db_user}:{db_pass}@127.0.0.1:5432/{db_name}"
        )

    auth = (current.get("AUTH_SECRET") or "").strip()
    if len(auth) < 32:
        updates["AUTH_SECRET"] = secrets_mod.token_hex(32)

    if not (current.get("MINUTA_GOOGLE_SCRIPT_TOKEN") or "").strip():
        updates["MINUTA_GOOGLE_SCRIPT_TOKEN"] = secrets_mod.token_hex(32)
    if not (current.get("WHATSAPP_ASSISTANT_API_URL") or "").strip():
        updates["WHATSAPP_ASSISTANT_API_URL"] = "https://assistente.prestei.com"
    if not (current.get("NODE_OPTIONS") or "").strip():
        updates["NODE_OPTIONS"] = "--max-old-space-size=768"

    rewrite_env_file(DEPLOY_ENV_FILE, updates)
    sync_database_url_in_deploy_env()


def write_env_file(
    domain: str,
    db_password: str,
    auth_secret: str,
    *,
    host: str,
    ssh_password: str,
    user: str,
    app_dir: str,
    minuta_script_token: str | None = None,
) -> None:
    database_url = (
        f"postgresql://{DEFAULT_DB_USER}:{db_password}@127.0.0.1:5432/{DEFAULT_DB_NAME}"
    )
    minuta_token = (minuta_script_token or "").strip() or secrets_mod.token_hex(32)
    _ = ssh_password
    values: dict[str, str] = {
        "VPS_HOST": host,
        "VPS_USER": user,
        "VPS_APP_DIR": app_dir,
        "DOMAIN": domain,
        "ACME_EMAIL": f"admin@{domain}",
        "NODE_ENV": "production",
        "TZ": "America/Bahia",
        "AUTH_SECRET": auth_secret,
        "DATABASE_URL": database_url,
        "NODE_OPTIONS": "--max-old-space-size=768",
        "POSTGRES_DB": DEFAULT_DB_NAME,
        "POSTGRES_USER": DEFAULT_DB_USER,
        "POSTGRES_PASSWORD": db_password,
        "MINUTA_GOOGLE_SCRIPT_TOKEN": minuta_token,
        "WHATSAPP_ASSISTANT_API_URL": "https://assistente.prestei.com",
    }
    rewrite_env_file(DEPLOY_ENV_FILE, values)


def trust_host(host: str) -> None:
    if shutil.which("ssh-keyscan") is None:
        return
    known = Path.home() / ".ssh" / "known_hosts"
    known.parent.mkdir(parents=True, exist_ok=True)
    subprocess.call(
        ["ssh-keyscan", "-H", host],
        stdout=open(known, "a", encoding="utf-8"),
        stderr=subprocess.DEVNULL,
    )


def upload_env_to_host(
    app_dir: str,
    path: Path | None = None,
    *,
    pairs: list[tuple[str, str]] | None = None,
    host: str | None = None,
    user: str | None = None,
    password: str | None = None,
) -> list[str]:
    resolved = pairs if pairs is not None else env_pairs_for_vps(path)
    payload = base64.b64encode(env_bytes_from_pairs(resolved)).decode()
    cmd = (
        f"echo {payload} | base64 -d > {shlex.quote(app_dir)}/.env && "
        f"chmod 600 {shlex.quote(app_dir)}/.env"
    )
    code = run_ssh(cmd, host=host, user=user, password=password)
    if code != 0:
        die(f"env upload falhou (exit {code})")
    return [key for key, _ in resolved]


def wait_public_https(
    domain: str,
    *,
    host: str | None = None,
    user: str | None = None,
    password: str | None = None,
    attempts: int = 45,
) -> bool:
    """Aguarda https://domínio/login (DNS + certificado Caddy)."""
    check = (
        f"curl -fsS --max-time 10 'https://{domain}/login' >/dev/null 2>&1"
    )
    loop = (
        f"for i in $(seq 1 {attempts}); do "
        f"{check} && exit 0; sleep 4; done; exit 1"
    )
    return run_ssh(loop, host=host, user=user, password=password) == 0


def cmd_subir(argv: list[str]) -> int:
    argv = _coerce_subir_argv(argv)
    parser = argparse.ArgumentParser(
        description=(
            "VPS zerada: só IP + senha SSH + domínio → stack completa na VPS "
            "(PostgreSQL, app, HTTPS, seed inicial)."
        )
    )
    parser.add_argument("--host", "--ip", dest="host")
    parser.add_argument("--password", "--senha", dest="password")
    parser.add_argument("--domain", default=None, help="Domínio público (HTTPS)")
    parser.add_argument(
        "--strict-git",
        action="store_true",
        help="Exige commit local publicado no origin (opcional)",
    )
    parser.add_argument(
        "--use-secrets",
        action="store_true",
        help="Usa VPS_PASSWORD do .env.deploy (automação); padrão: pergunta a senha SSH",
    )
    parser.add_argument(
        "--gerar-env",
        action="store_true",
        help=f"Gera/sobrescreve {DEPLOY_ENV_FILE.name} (não mexe no `.env` de dev)",
    )
    parser.add_argument(
        "--sem-seed",
        action="store_true",
        help="Não roda prisma db seed mesmo com banco vazio",
    )
    parser.add_argument(
        "--sem-libreoffice",
        action="store_true",
        help="Bootstrap sem LibreOffice (~5–8 min a menos; PDF da minuta só após apt install na VPS)",
    )
    args = parser.parse_args(argv)

    secrets_from_file = load_deploy_env() if DEPLOY_ENV_FILE.is_file() else {}
    interactive = not args.host and not args.password and not args.domain
    if interactive:
        banner()
    ensure_local_tools()

    if interactive:
        host = ask("IP da VPS", default=secrets_from_file.get("VPS_HOST"))
        domain_raw = ask(
            "Domínio (ex.: escritorio.com.br)",
            default=secrets_from_file.get("DOMAIN"),
        )
        domain = normalize_domain(domain_raw)
        password = ensure_ssh_password(use_secrets_from_file=args.use_secrets)
    else:
        host = args.host or secrets_from_file.get("VPS_HOST") or ask("IP da VPS")
        password = ensure_ssh_password(
            cli_password=args.password,
            use_secrets_from_file=args.use_secrets,
        )
        domain_raw = args.domain or secrets_from_file.get("DOMAIN") or ask(
            "Domínio (ex.: escritorio.com.br)"
        )
        domain = normalize_domain(domain_raw)
    app_dir = secrets_from_file.get("VPS_APP_DIR") or DEFAULT_APP_DIR

    if args.gerar_env:
        existing_env = load_deploy_env()
        write_env_file(
            domain,
            secrets_mod.token_urlsafe(24),
            secrets_mod.token_hex(32),
            host=host,
            ssh_password=password,
            user=DEFAULT_USER,
            app_dir=app_dir,
            minuta_script_token=existing_env.get("MINUTA_GOOGLE_SCRIPT_TOKEN"),
        )
    else:
        prepare_local_env_for_subir(
            host=host,
            password=password,
            domain=domain,
            app_dir=app_dir,
        )
    trust_host(host)

    remote_url, branch = resolve_subir_git()
    print(f"\n==> Clone na VPS: {remote_clone_url(remote_url)} (branch {branch})")
    if args.strict_git:
        preflight_deploy(strict_clean=True)
    deploy_secrets = load_deploy_env()
    github_token = (
        os.environ.get("GITHUB_DEPLOY_TOKEN", "").strip()
        or deploy_secrets.get("GITHUB_DEPLOY_TOKEN", "").strip()
        or None
    )
    ssh_kw = {"host": host, "user": DEFAULT_USER, "password": password}
    deploy_extra: dict[str, str] = {}
    if not args.sem_seed:
        deploy_extra["DEPLOY_SEED_IF_EMPTY"] = "1"
    bootstrap_extra: dict[str, str] = {
        "DOMAIN": domain,
        "INSTALL_LOCAL_POSTGRES": "1",
    }
    if args.sem_libreoffice:
        bootstrap_extra["INSTALL_LIBREOFFICE"] = "0"

    subir_started = time.monotonic()
    step_started = subir_started

    def step_done() -> None:
        nonlocal step_started
        elapsed = time.monotonic() - step_started
        print(f"    (etapa: {elapsed:.0f}s)")
        step_started = time.monotonic()

    print("\n==> 1/7 Pré-requisitos na VPS (git, python3)")
    ensure_vps_prereqs(**ssh_kw)
    step_done()

    print("\n==> 2/7 Preparando pasta remota")
    if run_ssh(f"mkdir -p '{app_dir}'", **ssh_kw) != 0:
        die("mkdir remoto falhou")
    step_done()

    print("\n==> 3/7 Atualizando código na VPS (git)")
    git_sync_on_host(app_dir, remote_url, branch, github_token, **ssh_kw)
    step_done()

    sync_database_url_in_deploy_env()
    print(f"\n==> 4/7 Enviando {DEPLOY_ENV_FILE.name}")
    upload_env_to_host(app_dir, **ssh_kw)
    step_done()

    print("\n==> 5/7 Bootstrap (Node, Caddy, Postgres, systemd)")
    if (
        run_remote_sh_on_host(
            app_dir,
            "bootstrap",
            extra_env=bootstrap_extra,
            **ssh_kw,
        )
        != 0
    ):
        die("bootstrap falhou")
    step_done()

    print("\n==> 6/7 Build, migrate, seed (se vazio) e start")
    if (
        run_remote_sh_on_host(
            app_dir,
            "deploy",
            extra_env=deploy_extra or None,
            **ssh_kw,
        )
        != 0
    ):
        die("deploy falhou")
    step_done()

    print("\n==> 7/7 Caddy (SSL) + auto-deploy GitHub")
    run_ssh("systemctl reload caddy 2>/dev/null || systemctl restart caddy", **ssh_kw)
    timer_env = {
        "REMOTE_URL": remote_clone_url(remote_url),
        "DEPLOY_BRANCH": branch,
    }
    if run_remote_sh_on_host(app_dir, "install-timer", extra_env=timer_env, **ssh_kw) != 0:
        print("WARN: timer de auto-deploy não instalado — rode depois: remote install-timer")

    local_ok = wait_public_https(domain, **ssh_kw)
    step_done()
    print(
        f"\n==> Tempo total do subir: {time.monotonic() - subir_started:.0f}s "
        "(VPS nova: etapa 5 = apt lento + LibreOffice; etapa 6 = npm ci + next build)"
    )
    print()
    print("╔══════════════════════════════════════════════════════════╗")
    print("║                    VPS no ar                             ║")
    print("╚══════════════════════════════════════════════════════════╝")
    if local_ok:
        print(f"  HTTPS:             https://{domain}")
    else:
        print(f"  App (local VPS):   http://{host}/login")
        print(f"  HTTPS:             https://{domain} (aguardando DNS/certificado)")
        print(f"  Confira DNS A:     {domain} e www.{domain} → {host}")
    print(f"  Env de deploy no PC: {DEPLOY_ENV_FILE}")
    return 0


def cmd_push(argv: list[str]) -> int:
    reset = False
    zerar_banco = False
    if argv and argv[0] == "--reset-producao":
        reset = True
        argv = argv[1:]
    if argv and argv[0] == "--zerar-banco":
        zerar_banco = True
        argv = argv[1:]
    if reset and zerar_banco:
        die("use apenas um de: --reset-producao, --zerar-banco")

    use_secrets = "--use-secrets" in argv
    push_argv = [a for a in argv if a != "--use-secrets"]
    cli_password: str | None = None
    if push_argv and push_argv[0] == "--password" and len(push_argv) >= 2:
        cli_password = push_argv[1]
        push_argv = push_argv[2:]
    elif push_argv and push_argv[0].startswith("--password="):
        cli_password = push_argv[0].split("=", 1)[1]
        push_argv = push_argv[1:]

    if not DEPLOY_ENV_FILE.is_file():
        return cmd_subir(push_argv)

    secrets = load_deploy_env()
    if not secrets.get("VPS_HOST"):
        return cmd_subir(push_argv)

    ensure_ssh_password(cli_password=cli_password, use_secrets_from_file=use_secrets)

    app_dir = secrets.get("VPS_APP_DIR", DEFAULT_APP_DIR)
    domain = secrets.get("DOMAIN", DEFAULT_DOMAIN)

    print(f"==> Preparando diretório remoto {app_dir}")
    if run_ssh(f"mkdir -p '{app_dir}/deploy'") != 0:
        die("mkdir remoto falhou")

    print("==> Atualizando código na VPS (git)")
    remote_url, branch = preflight_deploy(strict_clean=False)
    token = secrets.get("GITHUB_DEPLOY_TOKEN", "").strip() or None
    git_sync_on_host(app_dir, remote_url, branch, token)

    sync_database_url_in_deploy_env()
    print(
        f"==> Enviando .env para a VPS (fonte: {DEPLOY_ENV_FILE.name}; "
        "DATABASE_URL alinhada a POSTGRES_PASSWORD no upload)"
    )
    upload_env_to_host(app_dir)

    print("==> Bootstrap remoto (idempotente)")
    if (
        run_ssh(
            remote_on_vps_command(
                app_dir,
                "bootstrap",
                extra_env={"DOMAIN": domain, "INSTALL_LOCAL_POSTGRES": "1"},
            )
        )
        != 0
    ):
        die("bootstrap falhou")

    if zerar_banco:
        remote_cmd = "zerar-banco"
        remote_extra_env = {"CONFIRMAR_ZERAR_BANCO": "sim"}
    elif reset:
        remote_cmd = "reset"
        remote_extra_env = None
    else:
        remote_cmd = "deploy"
        remote_extra_env = None
    print(f"==> {remote_cmd} na VPS")
    if run_ssh(remote_on_vps_command(app_dir, remote_cmd, extra_env=remote_extra_env)) != 0:
        die(f"{remote_cmd} falhou")

    print()
    print("Deploy concluído")
    print(f"    URL: https://{domain}")
    return 0


def cmd_env(argv: list[str]) -> int:
    """Envia `.env.deploy` para a VPS (sem chaves só locais) e reinicia o serviço."""
    parser = argparse.ArgumentParser(
        description=(
            f"Atualiza o .env na VPS a partir de {DEPLOY_ENV_FILE.name}. "
            "Chaves VPS_* e STANDBY_* ficam só no PC (não altera o `.env` de dev)."
        )
    )
    parser.add_argument("--host", "--ip", dest="host", help="Host/IP da VPS")
    parser.add_argument("--user", default=None, help=f"Usuário SSH (padrão: {DEFAULT_USER})")
    parser.add_argument("--password", "--senha", dest="password", help="Senha SSH")
    parser.add_argument(
        "--app-dir",
        default=None,
        help=f"Diretório do app na VPS (padrão: {DEFAULT_APP_DIR})",
    )
    parser.add_argument(
        "--no-restart",
        action="store_true",
        help="Não reinicia cobranca-app após enviar o .env",
    )
    parser.add_argument(
        "--use-secrets",
        action="store_true",
        help="Usa VPS_PASSWORD do .env.deploy; padrão: pergunta a senha SSH",
    )
    args = parser.parse_args(argv)

    require_deploy_env_file()
    sync_database_url_in_deploy_env()

    secrets = load_deploy_env()
    pairs = env_pairs_for_vps()

    host = (args.host or secrets.get("VPS_HOST") or "").strip() or ask("IP/host da VPS")
    user = (args.user or secrets.get("VPS_USER") or DEFAULT_USER).strip() or DEFAULT_USER
    password = ensure_ssh_password(
        cli_password=args.password,
        use_secrets_from_file=args.use_secrets,
    )
    app_dir = (
        args.app_dir or secrets.get("VPS_APP_DIR") or DEFAULT_APP_DIR
    ).strip() or DEFAULT_APP_DIR

    print(f"==> Enviando .env para {user}@{host}:{app_dir} (fonte: {DEPLOY_ENV_FILE})")
    keys = upload_env_to_host(
        app_dir,
        pairs=pairs,
        host=host,
        user=user,
        password=password,
    )
    print(f"==> {len(keys)} variáveis: {', '.join(keys)}")

    if args.no_restart:
        print("==> Reinício omitido (--no-restart)")
        return 0

    print("==> Reiniciando cobranca-app")
    code = run_ssh(
        "systemctl restart cobranca-app.service && "
        "systemctl --no-pager --full status cobranca-app.service | head -n 15",
        host=host,
        user=user,
        password=password,
    )
    if code != 0:
        die(f"restart falhou (exit {code})")
    print(".env da VPS atualizado")
    return 0


def cmd_sync(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--allow-dirty", action="store_true")
    args = parser.parse_args(argv)
    remote_url, branch = preflight_deploy(strict_clean=not args.allow_dirty)
    secrets = load_deploy_env()
    app_dir = secrets.get("VPS_APP_DIR", DEFAULT_APP_DIR)
    token = secrets.get("GITHUB_DEPLOY_TOKEN", "").strip() or None
    git_sync_on_host(app_dir, remote_url, branch, token)
    return 0


def cmd_preflight(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--allow-dirty", action="store_true")
    args = parser.parse_args(argv)
    url, branch = preflight_deploy(strict_clean=not args.allow_dirty)
    print(f"OK para deploy: origin/{branch} @ {url}")
    return 0


def cmd_status(_argv: list[str]) -> int:
    require_deploy_env_file()
    ensure_ssh_password()
    secrets = load_deploy_env()
    domain = secrets.get("DOMAIN", DEFAULT_DOMAIN)
    cmd = (
        "systemctl --no-pager --full status cobranca-app.service | head -n 25; "
        "echo '---'; "
        f"curl -I -sS https://{domain} | head -5 || true; "
        "echo '---'; "
        "curl -fsS http://127.0.0.1:3000/login >/dev/null && echo 'app:3000 OK' || echo 'app:3000 FAIL'"
    )
    return run_ssh(cmd)


def main() -> int:
    if len(sys.argv) < 2:
        print(
            "Uso: py deploy/vps.py {subir|push|env|sync|preflight|status|remote …}",
            file=sys.stderr,
        )
        return 2
    cmd = sys.argv[1]
    rest = sys.argv[2:]
    if cmd == "subir":
        return cmd_subir(rest)
    if cmd == "push":
        return cmd_push(rest)
    if cmd in ("env", "atualizar-env"):
        return cmd_env(rest)
    if cmd == "sync":
        return cmd_sync(rest)
    if cmd == "preflight":
        return cmd_preflight(rest)
    if cmd == "status":
        return cmd_status(rest)
    if cmd == "remote":
        return cmd_remote(rest)
    print(f"Comando desconhecido: {cmd}", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())