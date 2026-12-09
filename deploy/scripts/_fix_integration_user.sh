#!/usr/bin/env bash
set -uo pipefail
CORRECT_ID="${1:-${WHATSAPP_INTEGRATION_USER_ID:-}}"
if [ -z "$CORRECT_ID" ]; then
  echo "Defina WHATSAPP_INTEGRATION_USER_ID ou passe o UUID como argumento." >&2
  exit 1
fi
cd /var/www/whatsapp-assistant
ensure_env() {
  local key="$1" val="$2"
  if grep -qE "^${key}=" .env; then
    sed -i "s|^${key}=.*|${key}=${val}|" .env
  else
    printf '\n%s=%s\n' "${key}" "${val}" >> .env
  fi
}
ensure_env WHATSAPP_INTEGRATION_USER_ID "$CORRECT_ID"
ensure_env INTEGRATION_COBRANCA_USER_ID "$CORRECT_ID"
grep WHATSAPP_INTEGRATION_USER_ID .env
pm2 delete prestei 2>/dev/null || true
pm2 start ecosystem.config.cjs --update-env
pm2 save
sleep 4
SECRET=$(grep '^WHATSAPP_INTEGRATION_SECRET=' .env | cut -d= -f2-)
curl -s -w "\nsignup:%{http_code}\n" -X POST -H "Authorization: Bearer ${SECRET}" \
  http://127.0.0.1:3000/api/integrations/v1/whatsapp/connection/signup/start
curl -s -w "\nhealth:%{http_code}\n" -H "Authorization: Bearer ${SECRET}" \
  http://127.0.0.1:3000/api/integrations/v1/whatsapp/health | tail -4