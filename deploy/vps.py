#!/usr/bin/env python3
"""
Deploy no PC (subir, push, …) e na VPS (`remote bootstrap|deploy|…`).
Uso: py deploy/vps.py subir | push | remote deploy
"""
from __future__ import annotations

import sys
from pathlib import Path

_DEPLOY = Path(__file__).resolve().parent
ROOT = _DEPLOY.parent
ENV_FILE = ROOT / ".env"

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


def load_local_env() -> dict[str, str]:
    env: dict[str, str] = {}
    if ENV_FILE.is_file():
        env.update(parse_env_text(ENV_FILE.read_text(encoding="utf-8")))
    for k in (
        "VPS_HOST",
        "VPS_USER",
        "VPS_PASSWORD",
        "VPS_APP_DIR",
        "DOMAIN",
        "STANDBY_HOST",
        "STANDBY_USER",
        "STANDBY_PASSWORD",
    ):
        if os.environ.get(k):
            env[k] = os.environ[k]
    return env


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


def env_pairs_for_vps(path: Path | None = None) -> list[tuple[str, str]]:
    source = path or ENV_FILE
    if not source.is_file():
        die(f"Arquivo env ausente: {source}")
    return env_pairs_from_text(source.read_text(encoding="utf-8"), label=str(source))


def env_bytes_from_pairs(pairs: list[tuple[str, str]]) -> bytes:
    return ("\n".join(f"{key}={value}" for key, value in pairs) + "\n").encode("utf-8")


def env_bytes_for_vps(path: Path | None = None) -> bytes:
    return env_bytes_from_pairs(env_pairs_for_vps(path))


def read_pasted_env() -> str:
    if sys.stdin.isatty():
        print(
            "Cole o .env de produção (só KEY=valor).\n"
            "Finalize com Ctrl-D (Linux/macOS) ou Ctrl-Z Enter (Windows):\n",
            flush=True,
        )
    text = sys.stdin.read()
    if not text.strip():
        die("Nada colado — abortando")
    return text


def _import_paramiko():
    try:
        import paramiko  # type: ignore
    except ImportError:
        print(
            "Pacote paramiko ausente. Instale: py -m pip install -r deploy/requirements-deploy.txt",
            file=sys.stderr,
        )
        raise SystemExit(2) from None
    return paramiko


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
        print(command, flush=True)
        _, stdout, stderr = client.exec_command(command, timeout=timeout)
        out = stdout.read()
        err = stderr.read()
        if out:
            sys.stdout.buffer.write(out)
            sys.stdout.buffer.flush()
        if err:
            sys.stderr.buffer.write(err)
            sys.stderr.buffer.flush()
        return stdout.channel.recv_exit_status()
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
    secrets = load_local_env()
    host = host or secrets.get("VPS_HOST")
    user = user or secrets.get("VPS_USER", "root")
    password = password or secrets.get("VPS_PASSWORD")
    if not host or not password:
        print("Defina VPS_HOST e VPS_PASSWORD no .env na raiz", file=sys.stderr)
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
    if sys.platform == "win32":
        return True
    try:
        import termios  # noqa: F401
    except ImportError:
        return True
    return False


def run_ssh(
    command: str,
    *,
    host: str | None = None,
    user: str | None = None,
    password: str | None = None,
    timeout: int = 3600,
) -> int:
    secrets = load_local_env()
    host = host or secrets.get("VPS_HOST")
    user = user or secrets.get("VPS_USER", "root")
    password = password or secrets.get("VPS_PASSWORD")
    if not host or not password:
        print("Defina VPS_HOST e VPS_PASSWORD no .env na raiz", file=sys.stderr)
        return 2
    if use_paramiko_transport():
        return run_ssh_paramiko(command, host=host, user=user, password=password, timeout=timeout)
    return run_ssh_pty(command, host=host, user=user, password=password, timeout=timeout)


def remote_sh_path() -> Path:
    return DEPLOY / "remote.sh"


DEFAULT_USER = "root"
DEFAULT_DOMAIN = "danieljorgeadv.com"
DEFAULT_APP_DIR = "/opt/cobranca-condominial"
DEFAULT_DB_NAME = "cobranca_condominial"
DEFAULT_DB_USER = "cobranca"
DEFAULT_REMOTE_HTTPS = "https://github.com/prestei/cobranca-condominial.git"
# Apps Script (Aplicativo da Web) do termo — mesmo valor do seed / produção.
DEFAULT_MINUTA_GOOGLE_SCRIPT_WEB_APP_URL = (
    "https://script.google.com/macros/s/"
    "AKfycbypkehhOVFftIufx7J0zKxms9ddZDGbTXmfAvS4QvUg20Lf3JzwtXgdqBVIXZaEUNzXDg/exec"
)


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

    return resolve_remote_url(load_local_env()), branch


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




def cmd_remote(argv: list[str]) -> int:
    if not argv:
        die("remote: bootstrap | deploy | git-sync | auto-pull | reset | zerar-banco | install-timer")
    script = remote_sh_path()
    if not script.is_file():
        die(f"falta {script}")
    os.chmod(script, 0o755)
    return subprocess.call(["/bin/bash", str(script), argv[0], *argv[1:]])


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
    print("Informe o IP e a senha SSH. Domínio e demais segredos são automáticos.")
    print(f"(Domínio padrão: {DEFAULT_DOMAIN} — use --domain para outro.)")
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
            req = DEPLOY / "requirements-deploy.txt"
            code = subprocess.call([sys.executable, "-m", "pip", "install", "-q", "-r", str(req)])
            if code != 0:
                die(f"Falha ao instalar paramiko. Rode: {sys.executable} -m pip install -r deploy/requirements-deploy.txt")
        return
    for bin_name in ("python3", "ssh", "ssh-keyscan"):
        if shutil.which(bin_name) is None:
            die(f"Ferramenta local ausente: {bin_name}")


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
    minuta_web_app_url: str | None = None,
) -> None:
    database_url = (
        f"postgresql://{DEFAULT_DB_USER}:{db_password}@127.0.0.1:5432/{DEFAULT_DB_NAME}"
    )
    minuta_token = (minuta_script_token or "").strip() or secrets_mod.token_hex(32)
    minuta_url = (minuta_web_app_url or "").strip() or DEFAULT_MINUTA_GOOGLE_SCRIPT_WEB_APP_URL
    ENV_FILE.write_text(
        "\n".join(
            [
                f"VPS_HOST={host}",
                f"VPS_USER={user}",
                f"VPS_PASSWORD={ssh_password}",
                f"VPS_APP_DIR={app_dir}",
                f"DOMAIN={domain}",
                f"ACME_EMAIL=admin@{domain}",
                "NODE_ENV=production",
                f"AUTH_SECRET={auth_secret}",
                f"DATABASE_URL={database_url}",
                "NODE_OPTIONS=--max-old-space-size=768",
                f"POSTGRES_DB={DEFAULT_DB_NAME}",
                f"POSTGRES_USER={DEFAULT_DB_USER}",
                f"POSTGRES_PASSWORD={db_password}",
                f"MINUTA_GOOGLE_SCRIPT_WEB_APP_URL={minuta_url}",
                f"MINUTA_GOOGLE_SCRIPT_TOKEN={minuta_token}",
                "MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS=600000",
                "",
            ]
        ),
        encoding="utf-8",
    )
    ENV_FILE.chmod(0o600)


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


def git_sync_on_host(app_dir: str, remote_url: str, branch: str, github_token: str | None) -> None:
    cmd = remote_git_sync_command(
        app_dir=app_dir,
        remote_url=remote_clone_url(remote_url),
        branch=branch,
        github_token=github_token,
    )
    code = run_ssh(cmd)
    if code != 0:
        die(f"git sync falhou (exit {code})")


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


def cmd_subir(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="VPS nova (só IP + senha SSH)")
    parser.add_argument("--host", "--ip", dest="host")
    parser.add_argument("--password", "--senha", dest="password")
    parser.add_argument("--domain", default=DEFAULT_DOMAIN)
    parser.add_argument("--allow-dirty", action="store_true")
    parser.add_argument("--use-secrets", action="store_true")
    args = parser.parse_args(argv)

    secrets_from_file = load_local_env() if args.use_secrets else {}
    if not args.host or not args.password:
        if not (
            args.use_secrets
            and secrets_from_file.get("VPS_HOST")
            and secrets_from_file.get("VPS_PASSWORD")
        ):
            banner()
    ensure_local_tools()

    host = args.host or secrets_from_file.get("VPS_HOST") or ask("IP da VPS")
    password = args.password or secrets_from_file.get("VPS_PASSWORD") or ask(
        "Senha SSH (root)", secret=True
    )
    domain = normalize_domain(args.domain)
    app_dir = DEFAULT_APP_DIR
    existing_env = load_local_env()

    write_env_file(
        domain,
        secrets_mod.token_urlsafe(24),
        secrets_mod.token_hex(32),
        host=host,
        ssh_password=password,
        user=DEFAULT_USER,
        app_dir=app_dir,
        minuta_script_token=existing_env.get("MINUTA_GOOGLE_SCRIPT_TOKEN"),
        minuta_web_app_url=existing_env.get("MINUTA_GOOGLE_SCRIPT_WEB_APP_URL")
        or DEFAULT_MINUTA_GOOGLE_SCRIPT_WEB_APP_URL,
    )
    trust_host(host)

    print("\n==> Validando git local (commit publicado no origin)")
    remote_url, branch = preflight_deploy(strict_clean=not args.allow_dirty)
    deploy_secrets = load_local_env()
    github_token = (
        os.environ.get("GITHUB_DEPLOY_TOKEN", "").strip()
        or deploy_secrets.get("GITHUB_DEPLOY_TOKEN", "").strip()
        or None
    )

    print("\n==> 1/5 Preparando pasta remota")
    if run_ssh(f"mkdir -p '{app_dir}/deploy'") != 0:
        die("mkdir remoto falhou")

    print("\n==> 2/5 Atualizando código na VPS (git)")
    git_sync_on_host(app_dir, remote_url, branch, github_token)

    print("\n==> 3/5 Enviando .env")
    upload_env_to_host(app_dir)

    print("\n==> 4/5 Bootstrap")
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

    print("\n==> 5/5 Build, migrate e start")
    if run_ssh(remote_on_vps_command(app_dir, "deploy")) != 0:
        die("deploy falhou")

    print()
    print("╔══════════════════════════════════════════════════════════╗")
    print("║                    VPS no ar                             ║")
    print("╚══════════════════════════════════════════════════════════╝")
    print(f"  URL pública:       https://{domain}")
    print(f"  DNS A: {domain} e www.{domain} → {host}")
    print(f"  Config local:      {ENV_FILE}")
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

    if not ENV_FILE.is_file():
        return cmd_subir([])

    secrets = load_local_env()
    if not secrets.get("VPS_HOST") or not secrets.get("VPS_PASSWORD"):
        return cmd_subir([])

    app_dir = secrets.get("VPS_APP_DIR", DEFAULT_APP_DIR)
    domain = secrets.get("DOMAIN", DEFAULT_DOMAIN)

    print(f"==> Preparando diretório remoto {app_dir}")
    if run_ssh(f"mkdir -p '{app_dir}/deploy'") != 0:
        die("mkdir remoto falhou")

    print("==> Atualizando código na VPS (git)")
    remote_url, branch = preflight_deploy(strict_clean=False)
    token = secrets.get("GITHUB_DEPLOY_TOKEN", "").strip() or None
    git_sync_on_host(app_dir, remote_url, branch, token)

    print("==> Enviando .env para a VPS")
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
    """Sobe .env de produção colado (não lê o .env local) e reinicia o serviço."""
    parser = argparse.ArgumentParser(
        description=(
            "Atualiza o .env na VPS a partir do que você colar "
            "(não usa o .env local). SSH via flags, VPS_* no colar, ou prompt."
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
        "--file",
        "-f",
        type=Path,
        default=None,
        help="Arquivo com o env de produção (em vez de colar no terminal)",
    )
    parser.add_argument(
        "--no-restart",
        action="store_true",
        help="Não reinicia cobranca-app após enviar o .env",
    )
    args = parser.parse_args(argv)

    if args.file is not None:
        source = args.file.expanduser().resolve()
        if not source.is_file():
            die(f"Arquivo ausente: {source}")
        text = source.read_text(encoding="utf-8")
        label = str(source)
    else:
        text = read_pasted_env()
        label = "colar"

    raw = parse_env_text(text)
    pairs = env_pairs_from_text(text, label=label)

    host = (args.host or raw.get("VPS_HOST") or "").strip() or ask("IP/host da VPS")
    user = (args.user or raw.get("VPS_USER") or DEFAULT_USER).strip() or DEFAULT_USER
    password = (args.password or raw.get("VPS_PASSWORD") or "").strip() or ask(
        "Senha SSH", secret=True
    )
    app_dir = (
        args.app_dir or raw.get("VPS_APP_DIR") or DEFAULT_APP_DIR
    ).strip() or DEFAULT_APP_DIR

    print(f"==> Enviando .env limpo para {user}@{host}:{app_dir} (fonte: {label})")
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
    print("Env de produção atualizado")
    return 0


def cmd_sync(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--allow-dirty", action="store_true")
    args = parser.parse_args(argv)
    remote_url, branch = preflight_deploy(strict_clean=not args.allow_dirty)
    secrets = load_local_env()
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
    secrets = load_local_env()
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