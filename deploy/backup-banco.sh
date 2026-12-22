#!/usr/bin/env bash
# Backup PostgreSQL — invocado pelo timer systemd (19h America/Bahia).
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
cd "$APP_DIR"

if [[ ! -f .env ]]; then
  echo "ERROR: .env ausente em ${APP_DIR}" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a
export TZ="${TZ:-America/Bahia}"

exec /usr/bin/npm exec -- tsx --import ./src/test/shim-server-only.mts deploy/backup-banco-run.ts