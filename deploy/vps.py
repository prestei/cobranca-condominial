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
_VPS_REMOTE_BASH = '#!/usr/bin/env bash\n# Deploy na VPS — um único entrypoint.\nset -euo pipefail\nusage() {\n  echo "Uso: vps.py {bootstrap|deploy|git-sync|auto-pull|reset|zerar-banco|install-timer}"\n}\n\nwrite_systemd_units() {\n  local app_dir="${APP_DIR:-/opt/cobranca-condominial}"\n  tee /etc/systemd/system/cobranca-app.service > /dev/null <<UNIT\n[Unit]\nDescription=Cobrança condominial (Next.js)\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nType=simple\nUser=cobranca\nGroup=cobranca\nWorkingDirectory=${app_dir}\nEnvironmentFile=${app_dir}/.env\nEnvironment=NODE_ENV=production\nExecStart=/usr/bin/npm run start -- --hostname 127.0.0.1 --port 3000\nRestart=on-failure\nRestartSec=5\nTimeoutStopSec=30\nKillSignal=SIGTERM\nNice=5\nNoNewPrivileges=true\nPrivateTmp=true\n\n[Install]\nWantedBy=multi-user.target\nUNIT\n\n  tee /etc/systemd/system/cobranca-auto-deploy.service > /dev/null <<UNIT\n[Unit]\nDescription=Cobrança condominial — auto deploy (git pull + build)\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nType=oneshot\nUser=root\nEnvironment=HOME=/root\nEnvironment=APP_DIR=${app_dir}\nEnvironment=DEPLOY_BRANCH=main\nEnvironment=DEPLOY_REMOTE=origin\nExecStart=/usr/bin/python3 ${app_dir}/deploy/vps.py remote auto-pull\nNice=10\nIOSchedulingClass=best-effort\nIOSchedulingPriority=7\nUNIT\n\n  tee /etc/systemd/system/cobranca-auto-deploy.timer > /dev/null <<UNIT\n[Unit]\nDescription=Cobrança condominial — verificar GitHub a cada 2 minutos\n\n[Timer]\nOnBootSec=2min\nOnUnitActiveSec=2min\nAccuracySec=30s\nPersistent=true\nUnit=cobranca-auto-deploy.service\n\n[Install]\nWantedBy=timers.target\nUNIT\n  chmod 644 /etc/systemd/system/cobranca-app.service \\\n    /etc/systemd/system/cobranca-auto-deploy.service \\\n    /etc/systemd/system/cobranca-auto-deploy.timer\n}\n\n# --- bootstrap ---\ncmd_bootstrap() {\nset -euo pipefail\n# Bootstrap na VPS limpa: Node, Caddy, PostgreSQL, firewall, systemd — sem Docker.\nset -euo pipefail\n\nAPP_DIR="${APP_DIR:-/opt/cobranca-condominial}"\nDOMAIN="${DOMAIN:-danieljorgeadv.com}"\nINSTALL_LOCAL_POSTGRES="${INSTALL_LOCAL_POSTGRES:-1}"\nENV_FILE="${APP_DIR}/.env"\n\nlog() { echo "==> $*"; }\n\nload_env() {\n  if [[ -f "$ENV_FILE" ]]; then\n    set -a\n    # shellcheck disable=SC1090\n    source "$ENV_FILE"\n    set +a\n  fi\n}\n\ninstall_base() {\n  export DEBIAN_FRONTEND=noninteractive\n  apt-get update -y\n  apt-get install -y curl git ufw openssl ca-certificates gnupg rsync build-essential\n}\n\ninstall_node() {\n  if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then\n    log "Node já instalado: $(node -v) / npm $(npm -v)"\n    return\n  fi\n  # Pacote nodejs do Ubuntu costuma vir sem npm; NodeSource traz os dois.\n  log "Instalando Node.js 22 + npm (NodeSource)"\n  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -\n  apt-get install -y nodejs\n  if ! command -v npm >/dev/null 2>&1; then\n    apt-get install -y npm || true\n  fi\n  if ! command -v npm >/dev/null 2>&1; then\n    die "npm indisponível após instalação do Node"\n  fi\n  node -v\n  npm -v\n}\n\ninstall_caddy() {\n  if command -v caddy >/dev/null 2>&1; then\n    log "Caddy já instalado"\n    return\n  fi\n  log "Instalando Caddy"\n  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https\n  curl -1sLf \'https://dl.cloudsmith.io/public/caddy/stable/gpg.key\' \\\n    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg\n  curl -1sLf \'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt\' \\\n    | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null\n  apt-get update -y\n  apt-get install -y caddy\n}\n\ninstall_postgres() {\n  if [[ "$INSTALL_LOCAL_POSTGRES" != "1" ]]; then\n    log "PostgreSQL local desligado (INSTALL_LOCAL_POSTGRES=0)"\n    return\n  fi\n\n  if ! command -v psql >/dev/null 2>&1; then\n    log "Instalando PostgreSQL"\n    apt-get install -y postgresql postgresql-contrib\n  else\n    log "PostgreSQL já instalado"\n  fi\n  systemctl enable --now postgresql\n\n  local db_name="${POSTGRES_DB:-cobranca_condominial}"\n  local db_user="${POSTGRES_USER:-cobranca}"\n  local db_pass="${POSTGRES_PASSWORD:-}"\n\n  if [[ -z "$db_pass" ]]; then\n    die "POSTGRES_PASSWORD ausente em .env"\n  fi\n\n  log "Garantindo role/banco ${db_user}/${db_name}"\n  sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL\nDO \\$\\$\nBEGIN\n  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = \'${db_user}\') THEN\n    CREATE ROLE ${db_user} LOGIN PASSWORD \'${db_pass}\';\n  ELSE\n    ALTER ROLE ${db_user} WITH LOGIN PASSWORD \'${db_pass}\';\n  END IF;\nEND\n\\$\\$;\nSQL\n\n  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname=\'${db_name}\'" | grep -q 1; then\n    sudo -u postgres createdb -O "${db_user}" "${db_name}"\n  fi\n\n  # Acesso local via senha (app em 127.0.0.1)\n  local pg_hba\n  pg_hba="$(sudo -u postgres psql -tAc \'SHOW hba_file\')"\n  if [[ -n "$pg_hba" && -f "$pg_hba" ]]; then\n    if ! grep -q "cobranca-app-local" "$pg_hba"; then\n      echo "# cobranca-app-local" >>"$pg_hba"\n      echo "host    ${db_name}    ${db_user}    127.0.0.1/32    scram-sha-256" >>"$pg_hba"\n      echo "host    ${db_name}    ${db_user}    ::1/128         scram-sha-256" >>"$pg_hba"\n      systemctl reload postgresql || systemctl restart postgresql\n    fi\n  fi\n}\n\nconfigure_swap() {\n  local swapfile="/swapfile"\n  local size_mb="${SWAP_MB:-2048}"\n  if swapon --show 2>/dev/null | grep -q "$swapfile"; then\n    log "Swap ${swapfile} já ativo"\n    return\n  fi\n  if [[ -f "$swapfile" ]]; then\n    swapon "$swapfile" 2>/dev/null && return\n  fi\n  log "Swap ${size_mb}MB (${swapfile}) para npm ci / next build"\n  fallocate -l "${size_mb}M" "$swapfile" 2>/dev/null || dd if=/dev/zero of="$swapfile" bs=1M count="$size_mb" status=none\n  chmod 600 "$swapfile"\n  mkswap "$swapfile" >/dev/null\n  swapon "$swapfile"\n  if ! grep -q "$swapfile" /etc/fstab 2>/dev/null; then\n    echo "$swapfile none swap sw 0 0" >>/etc/fstab\n  fi\n}\n\nconfigure_firewall() {\n  log "Firewall UFW (22/80/443)"\n  ufw allow OpenSSH >/dev/null 2>&1 || ufw allow 22/tcp >/dev/null 2>&1 || true\n  ufw allow 80/tcp >/dev/null 2>&1 || true\n  ufw allow 443/tcp >/dev/null 2>&1 || true\n  ufw --force enable >/dev/null 2>&1 || true\n}\n\nconfigure_caddy() {\n  local email="${ACME_EMAIL:-admin@${DOMAIN}}"\n  log "Configurando Caddy para ${DOMAIN}"\n  mkdir -p /etc/caddy\n  cat > /etc/caddy/Caddyfile <<EOF\n{\n  email ${email}\n}\n\n${DOMAIN}, www.${DOMAIN} {\n  encode gzip zstd\n  reverse_proxy 127.0.0.1:3000\n\n  header {\n    Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"\n    X-Content-Type-Options nosniff\n    X-Frame-Options DENY\n    Referrer-Policy strict-origin-when-cross-origin\n    -Server\n  }\n}\n\n# Acesso direto pelo IP enquanto o DNS não propaga (HTTP)\n:80 {\n  reverse_proxy 127.0.0.1:3000\n}\nEOF\n  systemctl enable --now caddy\n  systemctl reload caddy || systemctl restart caddy\n}\n\n\n\ninstall_app_unit() {\n  log "Instalando unit systemd cobranca-app"\n  id -u cobranca >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin cobranca\n  mkdir -p "$APP_DIR"\n  chown -R cobranca:cobranca "$APP_DIR" || true\n\n  write_systemd_units\n  systemctl daemon-reload\n  systemctl enable cobranca-app.service >/dev/null 2>&1 || true\n}\n\ndie() { echo "ERROR: $*" >&2; exit 1; }\n\n  load_env\n  install_base\n  install_node\n  install_caddy\n  install_postgres\n  configure_swap\n  configure_firewall\n  configure_caddy\n  install_app_unit\n  log "Bootstrap concluído"\n}\n\n# --- deploy ---\ncmd_deploy() {\nset -euo pipefail\n# Deploy na VPS sem Docker: migrate → build → restart systemd.\nset -euo pipefail\n\n# Evita corrida entre GitHub Actions e npm run vps:push no mesmo host.\nexec 9>/var/lock/cobranca-deploy.lock\nif ! flock -w 900 9; then\n  echo "ERROR: outro deploy ainda em andamento (lock /var/lock/cobranca-deploy.lock)" >&2\n  exit 1\nfi\n\nAPP_DIR="${APP_DIR:-/opt/cobranca-condominial}"\ncd "$APP_DIR"\n\n# Build válido anterior (rollback se migrate/build/healthcheck falhar).\nNEXT_BACKUP_DIR=".next-deploy-backup"\n\nnext_runnable() {\n  [[ -d .next ]] && [[ -f .next/BUILD_ID ]] && [[ -f .next/prerender-manifest.json ]]\n}\n\nrollback_next_and_restart() {\n  local code="${1:-1}"\n  if [[ "${DEPLOY_HAD_NEXT_BACKUP:-0}" -eq 1 && -d "$NEXT_BACKUP_DIR" ]]; then\n    echo "==> Rollback: restaurando .next anterior e subindo cobranca-app" >&2\n    rm -rf .next 2>/dev/null || true\n    mv "$NEXT_BACKUP_DIR" .next\n    systemctl daemon-reload >/dev/null 2>&1 || true\n    systemctl restart cobranca-app.service >/dev/null 2>&1 \\\n      || systemctl start cobranca-app.service >/dev/null 2>&1 \\\n      || true\n  fi\n  trap - ERR\n  exit "$code"\n}\n\ndeploy_trap_err() {\n  echo "==> Deploy falhou — executando rollback (se houver build anterior)" >&2\n  rollback_next_and_restart "$?"\n}\n\ntrap deploy_trap_err ERR\n\nENV_FILE=".env"\nif [[ ! -f "$ENV_FILE" ]]; then\n  echo "ERROR: falta ${ENV_FILE} na raiz do app (${APP_DIR})" >&2\n  exit 1\nfi\n\nset -a\n# shellcheck disable=SC1090\nsource "$ENV_FILE"\nset +a\n\nif [[ -z "${DATABASE_URL:-}" ]]; then\n  echo "ERROR: DATABASE_URL obrigatória em ${ENV_FILE}" >&2\n  exit 1\nfi\nif [[ -z "${AUTH_SECRET:-}" || ${#AUTH_SECRET} -lt 32 ]]; then\n  echo "ERROR: AUTH_SECRET com pelo menos 32 caracteres" >&2\n  exit 1\nfi\n\necho "==> Dependências"\n# Para o app para não travar remoção de node_modules.\nsystemctl stop cobranca-app.service >/dev/null 2>&1 || true\n\nDEPLOY_HAD_NEXT_BACKUP=0\nif next_runnable; then\n  rm -rf "$NEXT_BACKUP_DIR"\n  mv .next "$NEXT_BACKUP_DIR"\n  DEPLOY_HAD_NEXT_BACKUP=1\n  echo "==> Backup do build em uso: ${NEXT_BACKUP_DIR}"\nelif [[ -d .next ]]; then\n  # Resíduo de build interrompido — não serve para rollback.\n  rm -rf .next\nfi\n\n# Evita ENOTEMPTY/ENOENT residual de installs interrompidos ou em corrida.\nchmod -R u+w node_modules 2>/dev/null || true\nrm -rf node_modules\n# .env pode definir NODE_ENV=production; o build ainda precisa de devDependencies (Tailwind, TS).\nif ! npm ci --include=dev; then\n  echo "==> npm ci falhou; limpando cache e retentando"\n  npm cache clean --force >/dev/null 2>&1 || true\n  rm -rf node_modules\n  npm ci --include=dev\nfi\n\necho "==> Prisma generate + migrate deploy"\nnpx prisma generate\n\nprisma_mark_applied() {\n  npx prisma migrate resolve --applied "$1" >/dev/null 2>&1 || true\n}\n\n# psql via DATABASE_URL (já carregado de .env).\ndb_has_app_schema() {\n  local reg\n  # Aceita legado inglês ("user") ou schema PT atual ("usuario"/"condominio").\n  reg="$(psql "$DATABASE_URL" -tAc "SELECT COALESCE(to_regclass(\'public.\\"user\\"\')::text, to_regclass(\'public.usuario\')::text, to_regclass(\'public.condominio\')::text)" 2>/dev/null | tr -d \'[:space:]\')"\n  [[ -n "$reg" && "$reg" != "-" ]]\n}\n\nprisma_resolve_failed() {\n  local names name\n  names="$(psql "$DATABASE_URL" -tAc "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL ORDER BY started_at" 2>/dev/null || true)"\n  while IFS= read -r name; do\n    name="$(printf \'%s\' "$name" | tr -d \'[:space:]\')"\n    [[ -z "$name" ]] && continue\n    echo "==> Migration falha pendente: resolve --rolled-back ${name}"\n    npx prisma migrate resolve --rolled-back "$name" || true\n  done <<< "$names"\n}\n\nif db_has_app_schema; then\n  # Schema legado (pré-squash): marcar migration inicial como aplicada sem recriar tabelas.\n  echo "==> Banco com schema existente: marcar migration inicial e migrate deploy"\n  prisma_mark_applied "20260307131500_initial"\n  prisma_resolve_failed\n  npx prisma migrate deploy\nelse\n  echo "==> Banco vazio (VPS nova): migrate deploy"\n  prisma_resolve_failed\n  npx prisma migrate deploy\nfi\n\n# VPS típica (~1,5 GiB RAM): webpack evita pico de memória do Turbopack; swap reduz OOM no npm ci/build.\nensure_swap_for_build() {\n  local swapfile="/swapfile"\n  local size_mb="${DEPLOY_SWAP_MB:-2048}"\n  local min_total_mb="${DEPLOY_SWAP_MIN_MB:-1536}"\n  local current_mb\n  current_mb="$(free -m | awk \'/^Swap:/ {print $2}\')"\n  if [[ "${current_mb:-0}" -ge "$min_total_mb" ]]; then\n    return\n  fi\n  if swapon --show 2>/dev/null | grep -q "$swapfile"; then\n    return\n  fi\n  echo "==> Swap atual ${current_mb:-0}MB < ${min_total_mb}MB — criando ${size_mb}MB em ${swapfile}"\n  fallocate -l "${size_mb}M" "$swapfile" 2>/dev/null || dd if=/dev/zero of="$swapfile" bs=1M count="$size_mb" status=progress\n  chmod 600 "$swapfile"\n  mkswap "$swapfile" >/dev/null\n  swapon "$swapfile"\n}\n\nensure_swap_for_build\n\necho "==> Build Next.js (webpack — menor pico de RAM que Turbopack)"\n# Não reutiliza NODE_OPTIONS do .env (ex.: 384 MB para o runtime); build precisa de heap maior.\nBUILD_NODE_OPTIONS="${DEPLOY_BUILD_NODE_OPTIONS:---max-old-space-size=1536}"\nNODE_OPTIONS="$BUILD_NODE_OPTIONS" npm run build -- --webpack\n\nif ! next_runnable; then\n  echo "ERROR: build não gerou .next utilizável (BUILD_ID / prerender-manifest)" >&2\n  rollback_next_and_restart 1\nfi\n\necho "==> Permissões do usuário do serviço"\nid -u cobranca >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin cobranca\nchown -R cobranca:cobranca "$APP_DIR"\n\nif declare -f write_systemd_units >/dev/null 2>&1; then\n  echo "==> Atualiza unit systemd"\n  write_systemd_units\nfi\n\necho "==> Reinicia serviço"\nsystemctl daemon-reload || true\nsystemctl enable cobranca-app.service >/dev/null 2>&1 || true\nsystemctl restart cobranca-app.service\n\necho "==> Healthcheck"\nok=0\nfor i in $(seq 1 40); do\n  if curl -fsS "http://127.0.0.1:3000/login" >/dev/null 2>&1; then\n    ok=1\n    break\n  fi\n  sleep 2\ndone\nif [[ "$ok" -ne 1 ]]; then\n  echo "ERROR: app não respondeu em :3000" >&2\n  journalctl -u cobranca-app.service -n 80 --no-pager || true\n  rollback_next_and_restart 1\nfi\n\nif [[ "${DEPLOY_HAD_NEXT_BACKUP:-0}" -eq 1 ]]; then\n  rm -rf "$NEXT_BACKUP_DIR"\nfi\ntrap - ERR\n\necho "Deploy OK (Node + PostgreSQL, sem Docker)"\nsystemctl --no-pager --full status cobranca-app.service | head -n 20 || true\n}\n\n# --- git-sync ---\ncmd_git_sync() {\nset -euo pipefail\n# Atualiza o código na VPS via git (clone, fetch + reset). Preserva .env na raiz.\nset -euo pipefail\n\nAPP_DIR="${APP_DIR:-/opt/cobranca-condominial}"\nBRANCH="${DEPLOY_BRANCH:-main}"\nREMOTE_NAME="${DEPLOY_REMOTE:-origin}"\nREMOTE_URL="${REMOTE_URL:-https://github.com/prestei/cobranca-condominial.git}"\n\nlog() { echo "==> $*"; }\ndie() { echo "ERROR: $*" >&2; exit 1; }\n\nif [[ -z "$REMOTE_URL" ]]; then\n  die "REMOTE_URL obrigatório"\nfi\n\n# Repo privado: passe GITHUB_DEPLOY_TOKEN (read-only) no ambiente do comando.\nif [[ -n "${GITHUB_DEPLOY_TOKEN:-}" ]] && [[ "$REMOTE_URL" == https://github.com/* ]]; then\n  REMOTE_URL="https://${GITHUB_DEPLOY_TOKEN}@github.com/${REMOTE_URL#https://github.com/}"\nfi\n\ngit config --global --add safe.directory "$APP_DIR" 2>/dev/null || true\nexport HOME="${HOME:-/root}"\nGIT=(git -c "safe.directory=${APP_DIR}")\n\nENV_FILE="${APP_DIR}/.env"\nENV_BACKUP=""\nRUNTIME_BACKUP=""\n\nbackup_local_state() {\n  if [[ -f "$ENV_FILE" ]]; then\n    ENV_BACKUP="$(mktemp)"\n    cp -a "$ENV_FILE" "$ENV_BACKUP"\n  fi\n  if [[ -d "${APP_DIR}/deploy/runtime" ]]; then\n    RUNTIME_BACKUP="$(mktemp -d)"\n    cp -a "${APP_DIR}/deploy/runtime/." "$RUNTIME_BACKUP/" || true\n  fi\n}\n\nrestore_local_state() {\n  if [[ -n "$ENV_BACKUP" && -f "$ENV_BACKUP" ]]; then\n    cp -a "$ENV_BACKUP" "$ENV_FILE"\n    chmod 600 "$ENV_FILE"\n    rm -f "$ENV_BACKUP"\n  fi\n  if [[ -n "$RUNTIME_BACKUP" && -d "$RUNTIME_BACKUP" ]]; then\n    mkdir -p "${APP_DIR}/deploy/runtime"\n    cp -a "$RUNTIME_BACKUP"/. "${APP_DIR}/deploy/runtime/"\n    rm -rf "$RUNTIME_BACKUP"\n  fi\n}\n\nsync_tree() {\n  backup_local_state\n  cd "$APP_DIR"\n  "${GIT[@]}" fetch --prune "$REMOTE_NAME" "$BRANCH"\n  "${GIT[@]}" reset --hard "${REMOTE_NAME}/${BRANCH}"\n  # Sem -x: preserva node_modules, .next e .env (gitignored).\n  "${GIT[@]}" clean -fd\n  restore_local_state\n}\n\nmkdir -p "$APP_DIR"\n\nif [[ ! -d "${APP_DIR}/.git" ]]; then\n  log "Git: primeiro checkout (${BRANCH}) em ${APP_DIR}"\n  backup_local_state\n  if [[ -z "$(find "$APP_DIR" -mindepth 1 -maxdepth 1 -print -quit 2>/dev/null)" ]]; then\n    "${GIT[@]}" clone --branch "$BRANCH" --single-branch "$REMOTE_URL" "$APP_DIR"\n  else\n    cd "$APP_DIR"\n    "${GIT[@]}" init -b "$BRANCH"\n    "${GIT[@]}" remote add "$REMOTE_NAME" "$REMOTE_URL" 2>/dev/null \\\n      || "${GIT[@]}" remote set-url "$REMOTE_NAME" "$REMOTE_URL"\n    "${GIT[@]}" fetch --prune "$REMOTE_NAME" "$BRANCH"\n    "${GIT[@]}" reset --hard "${REMOTE_NAME}/${BRANCH}"\n    "${GIT[@]}" clean -fd\n  fi\n  restore_local_state\nelse\n  log "Git: atualizando ${BRANCH} em ${APP_DIR}"\n  cd "$APP_DIR"\n  "${GIT[@]}" remote set-url "$REMOTE_NAME" "$REMOTE_URL" 2>/dev/null \\\n    || "${GIT[@]}" remote add "$REMOTE_NAME" "$REMOTE_URL"\n  sync_tree\nfi\n\nchmod +x "${APP_DIR}/deploy/vps.py" 2>/dev/null || true\nlog "Git sync concluído ($("${GIT[@]}" -C "$APP_DIR" rev-parse --short HEAD))"\n}\n\n# --- auto-pull ---\ncmd_auto_pull() {\nset -euo pipefail\n# Poll na VPS: se main avançou no GitHub, puxa e faz deploy.\n# Instalado como systemd timer (deploy automático).\nset -euo pipefail\n\nAPP_DIR="${APP_DIR:-/opt/cobranca-condominial}"\nBRANCH="${DEPLOY_BRANCH:-main}"\nREMOTE="${DEPLOY_REMOTE:-origin}"\nLOCK="/var/lock/cobranca-auto-deploy.lock"\nLOG_TAG="cobranca-auto-deploy"\n\nexec 9>"$LOCK"\nif ! flock -n 9; then\n  logger -t "$LOG_TAG" "já em execução — ignorando"\n  exit 0\nfi\n\ncd "$APP_DIR"\nexport HOME="${HOME:-/root}"\ngit config --global --add safe.directory "$APP_DIR" 2>/dev/null || true\n# Garante safe.directory mesmo sem HOME no systemd\nGIT_SAFE=(git -c "safe.directory=${APP_DIR}")\n\nif [[ ! -d .git ]]; then\n  logger -t "$LOG_TAG" "sem .git em ${APP_DIR} — abortando"\n  exit 1\nfi\n\n# Preserva env + estado blue/green fora do tracking\nENV_FILE=".env"\nENV_BACKUP=""\nRUNTIME_BACKUP=""\nif [[ -f "$ENV_FILE" ]]; then\n  ENV_BACKUP="$(mktemp)"\n  cp -a "$ENV_FILE" "$ENV_BACKUP"\nfi\nif [[ -d deploy/runtime ]]; then\n  RUNTIME_BACKUP="$(mktemp -d)"\n  cp -a deploy/runtime/. "$RUNTIME_BACKUP/" || true\nfi\n\n"${GIT_SAFE[@]}" fetch --prune "$REMOTE" "$BRANCH"\nLOCAL=$("${GIT_SAFE[@]}" rev-parse HEAD)\nREMOTE_SHA=$("${GIT_SAFE[@]}" rev-parse "refs/remotes/${REMOTE}/${BRANCH}")\n\nif [[ "$LOCAL" == "$REMOTE_SHA" ]]; then\n  exit 0\nfi\n\nlogger -t "$LOG_TAG" "atualizando ${LOCAL:0:7} → ${REMOTE_SHA:0:7}"\n"${GIT_SAFE[@]}" reset --hard "refs/remotes/${REMOTE}/${BRANCH}"\n\nif [[ -n "$ENV_BACKUP" && -f "$ENV_BACKUP" ]]; then\n  cp -a "$ENV_BACKUP" "$ENV_FILE"\n  chmod 600 "$ENV_FILE"\n  rm -f "$ENV_BACKUP"\nfi\nif [[ -n "$RUNTIME_BACKUP" && -d "$RUNTIME_BACKUP" ]]; then\n  mkdir -p deploy/runtime\n  cp -a "$RUNTIME_BACKUP"/. deploy/runtime/\n  rm -rf "$RUNTIME_BACKUP"\nfi\n\nchmod +x deploy/vps.py 2>/dev/null || true\nAPP_DIR="$APP_DIR" python3 deploy/vps.py remote deploy\nlogger -t "$LOG_TAG" "deploy concluído ${REMOTE_SHA:0:7}"\n}\n\n# --- zerar ---\ncmd_zerar_banco() {\nset -euo pipefail\n# Zera o PostgreSQL de produção, reaplica migrations e executa prisma db seed.\n# Uso na VPS (com .env na raiz):\n#   CONFIRMAR_ZERAR_BANCO=sim APP_DIR=/opt/cobranca-condominial bash deploy/zerar-banco-identidade.sh\nset -euo pipefail\n\nif [[ "${CONFIRMAR_ZERAR_BANCO:-}" != "sim" ]]; then\n  echo "ERROR: definir CONFIRMAR_ZERAR_BANCO=sim para apagar todos os dados do banco." >&2\n  exit 1\nfi\n\nAPP_DIR="${APP_DIR:-/opt/cobranca-condominial}"\ncd "$APP_DIR"\n\nENV_FILE=".env"\nif [[ ! -f "$ENV_FILE" ]]; then\n  echo "ERROR: falta ${ENV_FILE}" >&2\n  exit 1\nfi\n\nset -a\n# shellcheck disable=SC1090\nsource "$ENV_FILE"\nset +a\n\nif [[ -z "${DATABASE_URL:-}" ]]; then\n  echo "ERROR: DATABASE_URL obrigatória" >&2\n  exit 1\nfi\n\necho "==> Parando aplicação"\nsystemctl stop cobranca-app.service >/dev/null 2>&1 || true\n\necho "==> DROP SCHEMA public CASCADE (todos os dados operacionais)"\npsql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<\'SQL\'\nDROP SCHEMA IF EXISTS public CASCADE;\nCREATE SCHEMA public;\nGRANT ALL ON SCHEMA public TO PUBLIC;\nSQL\n\necho "==> Prisma generate + migrate deploy"\nnpx prisma generate\nnpx prisma migrate deploy\n\necho "==> Seed inicial (prisma)"\nnpx prisma db seed\n\necho "==> Banco zerado; seed inicial aplicado."\necho "==> Reiniciando aplicação"\nsystemctl start cobranca-app.service >/dev/null 2>&1 || true\n}\n\ncmd_reset() {\n  export CONFIRMAR_ZERAR_BANCO=sim\n  cmd_zerar_banco\n  cmd_deploy\n}\n\ncmd_install_timer() {\n  APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"\n  REMOTE_URL="${REMOTE_URL:-https://github.com/prestei/cobranca-condominial.git}"\n  BRANCH="${DEPLOY_BRANCH:-main}"\n  if [[ ! -f "${APP_DIR}/deploy/vps.py" ]]; then\n    echo "ERROR: rode um deploy completo antes (falta deploy/vps.py)" >&2\n    exit 1\n  fi\n  REMOTE_URL="$REMOTE_URL" DEPLOY_BRANCH="$BRANCH" APP_DIR="$APP_DIR" \\\n    python3 "${APP_DIR}/deploy/vps.py" remote git-sync\n  chmod +x "${APP_DIR}/deploy/vps.py"\n  write_systemd_units\n  systemctl daemon-reload\n  systemctl enable --now cobranca-auto-deploy.timer\n  systemctl status cobranca-auto-deploy.timer --no-pager || true\n  echo "Auto-deploy instalado (timer a cada 2 min)."\n}\n\nCMD="${1:-}"\nshift || true\ncase "$CMD" in\n  bootstrap) cmd_bootstrap "$@" ;;\n  deploy) cmd_deploy "$@" ;;\n  git-sync) cmd_git_sync "$@" ;;\n  auto-pull) cmd_auto_pull "$@" ;;\n  reset) cmd_reset "$@" ;;\n  zerar-banco) cmd_zerar_banco "$@" ;;\n  install-timer) cmd_install_timer "$@" ;;\n  "") usage; exit 1 ;;\n  *) usage; exit 1 ;;\nesac\n'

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
    import tempfile

    fd, name = tempfile.mkstemp(suffix=".sh", prefix="vps-remote-")
    os.close(fd)
    path = Path(name)
    try:
        path.write_text(_VPS_REMOTE_BASH, encoding="utf-8")
        path.chmod(0o755)
        return subprocess.call(["/bin/bash", str(path), argv[0], *argv[1:]])
    finally:
        path.unlink(missing_ok=True)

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