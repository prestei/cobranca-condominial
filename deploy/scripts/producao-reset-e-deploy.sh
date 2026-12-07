#!/usr/bin/env bash
# Na VPS: zera banco (identidade mínima) + deploy completo sem catálogo demo.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
export CONFIRMAR_ZERAR_BANCO=sim
export SKIP_CATALOG_IMPORT=1

bash "$APP_DIR/deploy/scripts/zerar-banco-identidade.sh"
APP_DIR="$APP_DIR" bash "$APP_DIR/deploy/scripts/ci-remote-deploy.sh"