#!/usr/bin/env bash
# Zera o PostgreSQL de produção, reaplica migrations e grava só role + PRESTEI.
# Uso na VPS (com deploy/.env.production):
#   CONFIRMAR_ZERAR_BANCO=sim APP_DIR=/opt/cobranca-condominial bash deploy/scripts/zerar-banco-identidade.sh
set -euo pipefail

if [[ "${CONFIRMAR_ZERAR_BANCO:-}" != "sim" ]]; then
  echo "ERROR: definir CONFIRMAR_ZERAR_BANCO=sim para apagar todos os dados do banco." >&2
  exit 1
fi

APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
cd "$APP_DIR"

ENV_FILE="deploy/.env.production"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: falta ${ENV_FILE}" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL obrigatória" >&2
  exit 1
fi

echo "==> Parando aplicação"
systemctl stop cobranca-app.service >/dev/null 2>&1 || true

echo "==> DROP SCHEMA public CASCADE (todos os dados operacionais)"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO PUBLIC;
SQL

echo "==> Prisma generate + migrate deploy"
npx prisma generate
npx prisma migrate deploy

echo "==> Seed identidade (cargos + PRESTEI)"
node deploy/scripts/seed-identidade-producao.mjs

echo "==> Banco zerado; identidade mínima aplicada."