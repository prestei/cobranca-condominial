#!/usr/bin/env bash
# Sobe Code.gs + appsscript.json e cria nova versão do Aplicativo da Web (URL /exec não muda).
set -euo pipefail
cd "$(dirname "$0")"
SCRIPT_ID="1TimOGZM5JeuvbMghnX7Vsktyqjpka8vYjwLFkzJQipnkVx9Fi3dv9cLQ"
# Aplicativo da Web em produção (URL estável em modelo.ts):
CLASP_WEB_APP_DEPLOYMENT_ID="${CLASP_WEB_APP_DEPLOYMENT_ID:-AKfycbxR8MSwn-jIdYHFX-ZcnkY_DffB_Kjg5cTb9KsuHCYEMf_qg1FCNfvXoGuwb_H494B95Q}"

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