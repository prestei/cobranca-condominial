import os
import sys

import paramiko

password = os.environ.get("DEPLOY_PASSWORD", "")
if not password:
    print("DEPLOY_PASSWORD ausente", file=sys.stderr)
    sys.exit(1)

JOBS = [
    (
        "162.35.125.252",
        "cobranca-restart",
        r"""
set -eo pipefail
systemctl restart cobranca-app.service || systemctl restart cobranca-app
sleep 3
curl -s -o /dev/null -w "local_app:%{http_code}\n" http://127.0.0.1:3000/login
SECRET=$(grep '^WHATSAPP_ASSISTANT_INTEGRATION_SECRET=' /opt/cobranca-condominial/.env | cut -d= -f2-)
curl -s -w "\nlocal_gateway:%{http_code}" -H "Authorization: Bearer ${SECRET}" http://127.0.0.1:3000/api/integrations/v1/whatsapp/health | tail -3
""",
    ),
    (
        "162.35.125.252",
        "cobranca",
        r"""
set -eo pipefail
APP_DIR=/opt/cobranca-condominial
cd "$APP_DIR"
echo "[1] git sync..."
git fetch origin
git reset --hard origin/main
echo "[2] git ok: $(git rev-parse --short HEAD)"
ENV_FILE="$APP_DIR/.env"
ensure_env() {
  local key="$1" val="$2"
  [ -n "${val:-}" ] || return 0
  if grep -qE "^${key}=" "${ENV_FILE}" 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" "${ENV_FILE}"
  else
    printf '\n%s=%s\n' "${key}" "${val}" >> "${ENV_FILE}"
  fi
}
ensure_env WHATSAPP_ASSISTANT_API_URL "https://assistente.prestei.com"
if ! grep -q '^WHATSAPP_ASSISTANT_INTEGRATION_SECRET=' "$ENV_FILE" 2>/dev/null; then
  echo "FALHA: defina WHATSAPP_ASSISTANT_INTEGRATION_SECRET no .env da VPS"
  exit 1
fi
if ! grep -q '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null; then
  echo "[2b] DATABASE_URL ausente — tentando deploy/.env.production..."
  for SRC in "$APP_DIR/deploy/.env.production" "$APP_DIR/.env.production"; do
    [ -f "$SRC" ] || continue
  DBURL=$(grep -m1 '^DATABASE_URL=' "$SRC" 2>/dev/null | cut -d= -f2- || true)
    if [ -n "$DBURL" ]; then
      ensure_env DATABASE_URL "$DBURL"
      break
    fi
  done
fi
if ! grep -q '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null; then
  echo "Chaves no .env:"; grep -E '^[A-Z_]+=' "$ENV_FILE" | cut -d= -f1 || true
  echo "FALHA: defina DATABASE_URL no .env da VPS"
  exit 1
fi
echo "[2c] DATABASE_URL ok"
for KEY in AUTH_SECRET NODE_ENV; do
  if ! grep -q "^${KEY}=" "$ENV_FILE" 2>/dev/null; then
    for SRC in "$APP_DIR/deploy/.env.production" "$APP_DIR/.env.production"; do
      [ -f "$SRC" ] || continue
      VAL=$(grep -m1 "^${KEY}=" "$SRC" 2>/dev/null | cut -d= -f2- || true)
      if [ -n "$VAL" ]; then ensure_env "$KEY" "$VAL"; break; fi
    done
  fi
done
echo "[3] deploy remoto..."
APP_DIR="$APP_DIR" python3 "$APP_DIR/deploy/vps.py" remote deploy
echo COBRANCA_DEPLOY_OK
""",
    ),
    (
        "162.35.125.252",
        "assistente-local",
        r"""
set -eo pipefail
if [ ! -d /var/www/whatsapp-assistant ]; then echo "sem /var/www/whatsapp-assistant neste host"; exit 127; fi
cd /var/www/whatsapp-assistant
git fetch origin
git reset --hard origin/main
ensure_env() {
  local key="$1" val="$2"
  [ -n "${val:-}" ] || return 0
  if grep -qE "^${key}=" .env 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" .env
  else
    printf '\n%s=%s\n' "${key}" "${val}" >> .env
  fi
}
[ -f .env ] || cp .env.example .env
chmod +x scripts/deploy.sh
bash scripts/deploy.sh
SECRET=$(grep -E '^WHATSAPP_INTEGRATION_SECRET=' .env | cut -d= -f2-)
curl -s -w "\nhttp:%{http_code}" -H "Authorization: Bearer ${SECRET}" http://127.0.0.1:3000/api/integrations/v1/whatsapp/health | tail -5
""",
    ),
    (
        "162.35.101.207",
        "assistente",
        r"""
set -euo pipefail
cd /var/www/whatsapp-assistant
git fetch origin
git reset --hard origin/main
ensure_env() {
  local key="$1" val="$2"
  [ -n "${val:-}" ] || return 0
  if grep -qE "^${key}=" .env 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" .env
  else
    printf '\n%s=%s\n' "${key}" "${val}" >> .env
  fi
}
[ -f .env ] || cp .env.example .env
chmod +x scripts/deploy.sh
bash scripts/deploy.sh
SECRET=$(grep -E '^WHATSAPP_INTEGRATION_SECRET=' .env | cut -d= -f2-)
curl -s -w "\nhttp:%{http_code}" -H "Authorization: Bearer ${SECRET}" http://127.0.0.1:3000/api/integrations/v1/whatsapp/health | tail -5
""",
    ),
]


def run(host: str, label: str, script: str) -> int:
    print(f"\n=== {label} @ {host} ===", flush=True)
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    try:
        client.connect(
            host,
            username="root",
            password=password,
            timeout=30,
            allow_agent=False,
            look_for_keys=False,
        )
    except Exception as exc:
        print(f"SSH_FAIL {label}: {exc}", flush=True)
        return 127

    _stdin, stdout, stderr = client.exec_command(script, get_pty=True, timeout=3600)
    while True:
        line = stdout.readline()
        if not line:
            break
        sys.stdout.write(line)
        sys.stdout.flush()
    rest = stdout.read().decode()
    if rest:
        sys.stdout.write(rest)
    err = stderr.read().decode()
    if err.strip():
        sys.stderr.write(err)
    code = stdout.channel.recv_exit_status()
    client.close()
    print(f"EXIT {label} code={code}", flush=True)
    return code


if __name__ == "__main__":
    only = os.environ.get("DEPLOY_ONLY", "")
    jobs = [j for j in JOBS if not only or j[1] == only]
    exit_code = 0
    for host, label, script in jobs:
        code = run(host, label, script)
        if code != 0 and label == "cobranca":
            sys.exit(code)
        if code != 0:
            exit_code = code
    sys.exit(exit_code)