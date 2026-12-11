# Deploy

Um único arquivo Python: **`deploy/vps.py`**.

## No seu PC

```bash
npm run vps:subir    # VPS nova
npm run vps:push     # atualizar
npm run vps:env      # só atualiza .env na VPS (sem comentários) e reinicia
py deploy/vps.py sync | status | preflight
```

Config em **`.env`** na raiz do projeto. `vps:env` sobe só `KEY=valor` (sem comentários; omitindo `VPS_*` / standby).

No auto-deploy pelo GitHub Actions, cadastre também os secrets **`MINUTA_GOOGLE_SCRIPT_TOKEN`** e **`MINUTA_GOOGLE_SCRIPT_WEB_APP_URL`** (mesmos valores do `.env` local / Apps Script), além de `VPS_*` e WhatsApp.

## Na VPS

```bash
python3 deploy/vps.py remote bootstrap
python3 deploy/vps.py remote deploy
python3 deploy/vps.py remote git-sync
```

O passo `remote` executa o bash embutido no mesmo `vps.py` (bootstrap, migrate, build, units systemd em `/etc/systemd/system/`).

Seed do banco: `npx prisma db seed` (ver `prisma/seed.ts`).