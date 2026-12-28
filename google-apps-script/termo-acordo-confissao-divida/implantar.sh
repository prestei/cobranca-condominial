#!/usr/bin/env bash
# Sobe Code.gs + appsscript.json e cria nova versão do Aplicativo da Web (URL /exec não muda).
set -euo pipefail
cd "$(dirname "$0")"
SCRIPT_ID="1OIWdT1tVaqzB9Y2g0fOCzAY6cAJ4h9Szar7VVUQ1BoF7pT2vh-tSQddB"

if ! command -v npx >/dev/null; then
  echo "ERRO: precisa do Node/npx." >&2
  exit 1
fi

echo "==> Enviando arquivos (clasp push)"
npx --yes @google/clasp@3.4.1 push

echo ""
echo "==> Implantações existentes (anote o Deployment ID do Aplicativo da Web):"
npx --yes @google/clasp@3.4.1 deployments || true

if [[ -n "${CLASP_WEB_APP_DEPLOYMENT_ID:-}" ]]; then
  echo "==> Nova versão na implantação ${CLASP_WEB_APP_DEPLOYMENT_ID}"
  npx --yes @google/clasp@3.4.1 deploy -i "$CLASP_WEB_APP_DEPLOYMENT_ID" \
    --description "implantar.sh $(date -Iseconds)"
else
  echo ""
  echo "Próximo passo (uma vez defina CLASP_WEB_APP_DEPLOYMENT_ID no ambiente):"
  echo "  export CLASP_WEB_APP_DEPLOYMENT_ID=<id do Aplicativo da Web>"
  echo "  ./implantar.sh"
  echo ""
  echo "Ou no editor: Implantar → Gerenciar implantações → Aplicativo da Web → Editar → Nova versão → Implantar."
  echo "Editor: https://script.google.com/home/projects/${SCRIPT_ID}/edit"
fi