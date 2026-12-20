# Deploy

Entrypoint local: **`deploy/vps.py`**. Na VPS, `remote` executa **`deploy/remote.sh`**.

## No seu PC

```bash
npm run vps:subir    # VPS nova
npm run vps:push     # atualizar
npm run vps:env      # cola o .env de produção (não lê o .env local) e reinicia
py deploy/vps.py sync | status | preflight
```

Config de deploy local em **`.env`** na raiz (`vps:push` / `vps:subir`).

`vps:env` **não** usa o `.env` local: você cola (ou passa `-f`) o env de produção; sobe só `KEY=valor` sem comentários; `VPS_*` no colar/`--host`/`--password` servem só para o SSH e não vão para o arquivo remoto.

No auto-deploy pelo GitHub Actions, cadastre também os secrets **`MINUTA_GOOGLE_SCRIPT_TOKEN`** e **`MINUTA_GOOGLE_SCRIPT_WEB_APP_URL`** (mesmos valores do `.env` local / Apps Script), além de `VPS_*` e WhatsApp.

## Na VPS

```bash
python3 deploy/vps.py remote bootstrap
python3 deploy/vps.py remote deploy
python3 deploy/vps.py remote git-sync
```

O passo `remote` executa `deploy/remote.sh` (bootstrap, migrate, build em `.next-candidate` com app no ar, cutover só se build e healthcheck ok, units systemd em `/etc/systemd/system/`).

Seed do banco: `npx prisma db seed` (ver `prisma/seed.ts`).

### Planilha semanal (lançamentos mensais)

Na home, o sistema gera e disponibiliza a planilha de negociações. O envio automático por e-mail (toda segunda, 8h, fuso `America/Bahia`) usa:

- `LANCAMENTOS_MENSAIS_EMAIL_TO` — destinatários (vírgula ou ponto-e-vírgula)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — envio SMTP
- `CRON_SECRET` — opcional, para `POST /api/internal/cron/lancamentos-mensais` (`Authorization: Bearer …` ou `?forcar=1` para gerar e enviar na hora)