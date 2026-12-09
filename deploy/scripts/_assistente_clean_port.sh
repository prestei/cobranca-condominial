#!/usr/bin/env bash
set -uxo pipefail
cd /var/www/whatsapp-assistant
pm2 kill || true
pkill -f 'next-server' || true
pkill -f 'next start' || true
sleep 2
fuser -k 3000/tcp 2>/dev/null || true
sleep 2
ss -tlnp | grep 3000 || echo "3000 livre"
# restaurar conexão para CONNECTED (cadastro já feito no painel)
node -e "
require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
const p=new PrismaClient();
const uid=process.env.WHATSAPP_INTEGRATION_USER_ID;
p.connection.updateMany({where:{user_id:uid,type:'WHATSAPP_OFFICIAL'},data:{status:'CONNECTED'}})
  .then(r=>console.log('reconnected',r.count))
  .finally(()=>p.\$disconnect());
"
pm2 start ecosystem.config.cjs --update-env
pm2 save
sleep 6
pm2 status
SECRET=$(grep '^WHATSAPP_INTEGRATION_SECRET=' .env | cut -d= -f2-)
curl -s -w "\nhealth:%{http_code}\n" -H "Authorization: Bearer ${SECRET}" \
  http://127.0.0.1:3000/api/integrations/v1/whatsapp/health
curl -s -w "\npost_templates:%{http_code}\n" -X POST -H "Authorization: Bearer ${SECRET}" \
  -H "Content-Type: application/json" \
  -d '{"name":"deploy_route_probe","body":"probe"}' \
  http://127.0.0.1:3000/api/integrations/v1/whatsapp/templates | tail -2