# Deploy

Entrypoint local: **`deploy/vps.py`**. Na VPS, `remote` executa **`deploy/remote.sh`**.

## No seu PC

```bash
npm run subir        # VPS nova (pergunta IP, senha SSH e domínio)
npm run vps:push     # atualizar
npm run vps:env      # cola o .env de produção (não lê o .env local) e reinicia
py deploy/vps.py sync | status | preflight
```

Config de deploy no PC: **`.env.deploy`** na raiz (`cp .env.deploy.example .env.deploy`). O **`.env`** local é só para `npm run dev` — o `vps.py` **não altera** o `.env` de desenvolvimento.

Preencha `.env.deploy` com o env de produção (ex.: cópia do `.env` da VPS) + `VPS_HOST` (e opcionalmente `VPS_USER`, `VPS_APP_DIR`). A **senha SSH é perguntada na hora** (não precisa — e não é gravada — no arquivo). Para CI/scripts: `VPS_PASSWORD` no `.env.deploy` e `--use-secrets`.

Chaves `VPS_*` e `STANDBY_*` ficam só no PC e não sobem para o `.env` da aplicação na VPS.

`vps:env` reenvia o `.env.deploy` para a VPS e reinicia o app.

No auto-deploy pelo GitHub Actions, cadastre também o secret **`MINUTA_GOOGLE_SCRIPT_TOKEN`** (mesmo valor do `.env` local / `COBRANCA_MINUTA_TOKEN` no Apps Script). A URL do web app fica em `modelo.ts` (`MINUTA_GOOGLE_SCRIPT_WEB_APP_URL_PADRAO`), além de `VPS_*` e WhatsApp.

## Etapa 5 vs etapa 6 — não são dois “build” do app

| Etapa | O que roda | É `next build`? |
|-------|------------|-----------------|
| **5 – infra** | `apt`: Node, Caddy, Postgres, swap, systemd | **Não.** Mensagens como `Building dependency tree` são do **apt** (resolver pacotes Debian). O pacote `build-essential` (se aparecer em logs antigos) é só o toolchain gcc — também **não** compila o Next.js. |
| **6 – deploy** | `npm ci` → `prisma generate` (postinstall) → `prisma migrate` → **`npm run build`** → `next start` | **Sim — uma vez.** O build vai para `.next-candidate` e só então promove para `.next` (site continua no ar durante o build). |

No mesmo `subir` não há dois `next build`. O que pode parecer “segundo build”:

- **`prisma generate`** durante `npm ci` — gera o client do ORM, não é o build do front/API Next.
- **`vps:push` / auto-deploy** depois — novo `next build` só quando o código ou dependências mudam (não na mesma execução do `subir`).

PDF da minuta sem LibreOffice na VPS: o app tenta LibreOffice local e, se não houver, **Google Drive** (`service.ts`).

## Onde o `subir` demora (etapa 5 na VPS nova)

Downloads típicos no `archive.ubuntu.com` (~300–500 kB/s em VPS barata) + dpkg + `initdb` do Postgres. **LibreOffice não é mais instalado no bootstrap.**

| Etapa | O quê | Ordem de grandeza (1ª VPS) |
|-------|--------|------------------------------|
| **5 – infra** | apt (Postgres, keyring Caddy, etc.) | **~8–12 min** (varia com banda) |
| **6 – deploy** | `npm ci` + único `next build` (1 CPU) | **~5 min** |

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

### Backup diário do PostgreSQL (19h, America/Bahia)

Todo dia às **19h** o timer `cobranca-backup-banco.timer` executa `deploy/backup-banco.sh` (`pg_dump` → gzip → e-mail + Google Drive + cópia em `deploy/runtime/backups/`).

1. **E-mail:** `BACKUP_BANCO_EMAIL_TO` (padrão `contato@prestei.com`) e `SMTP_*` (Gmail: `smtp.gmail.com`, porta 587; use **senha de app** se a conta tiver 2FA).
2. **Google Drive:** crie um projeto Apps Script em `google-apps-script/backup-banco-dump/`, execute `configurarTokenBackup` e `autorizarEscoposBackup`, implante como **aplicativo da Web** (somente POST) na conta `danieljorgeadv@gmail.com` e defina `BACKUP_GOOGLE_SCRIPT_WEB_APP_URL` (+ token igual ao do servidor).
3. **Teste manual na VPS:** `sudo systemctl start cobranca-backup-banco.service` ou `POST /api/internal/cron/backup-banco?forcar=1` com `Authorization: Bearer $CRON_SECRET`.