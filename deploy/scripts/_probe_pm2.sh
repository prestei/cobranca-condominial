#!/usr/bin/env bash
set -euo pipefail
pm2 describe prestei | head -40
echo "---"
curl -s -o /dev/null -w "get_health:%{http_code}\n" -H "Authorization: Bearer $(grep '^WHATSAPP_INTEGRATION_SECRET=' /var/www/whatsapp-assistant/.env | cut -d= -f2-)" http://127.0.0.1:3000/api/integrations/v1/whatsapp/health
ls -la /var/www/whatsapp-assistant/.next/server 2>/dev/null | head -5