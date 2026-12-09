#!/usr/bin/env bash
set -euo pipefail
grep -n 'createTemplate\|post.*templates' /var/www/whatsapp-assistant/src/server/integrations/external/routes.ts || true
SECRET=$(grep '^WHATSAPP_INTEGRATION_SECRET=' /var/www/whatsapp-assistant/.env | cut -d= -f2-)
curl -s -w "\nlocal_post:%{http_code}\n" -X POST \
  -H "Authorization: Bearer ${SECRET}" \
  -H "Content-Type: application/json" \
  -d '{"name":"probe_local_m2m","body":"Ola {{1}}"}' \
  http://127.0.0.1:3000/api/integrations/v1/whatsapp/templates | tail -5