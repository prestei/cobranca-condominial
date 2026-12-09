#!/usr/bin/env bash
set -uo pipefail
cd /var/www/whatsapp-assistant
node -e "require('dotenv').config();const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.connection.updateMany({where:{user_id:process.env.WHATSAPP_INTEGRATION_USER_ID,type:'WHATSAPP_OFFICIAL'},data:{status:'CONNECTED'}}).then(r=>console.log('ok',r.count)).finally(()=>p.\$disconnect());"
SECRET=$(grep '^WHATSAPP_INTEGRATION_SECRET=' .env | cut -d= -f2-)
curl -s -H "Authorization: Bearer ${SECRET}" http://127.0.0.1:3000/api/integrations/v1/whatsapp/health
echo