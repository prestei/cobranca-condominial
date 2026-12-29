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

## Onde o `subir` demora (etapa 5 — conta fechada)

Na **sua VPS** o apt mostrou taxa real ao baixar do `archive.ubuntu.com` — não é “travamento”, é **volume ÷ banda**:

| Pacote (seu log) | Tamanho | Taxa medida | Só download |
|------------------|---------|-------------|-------------|
| build-essential | 66,9 MB | 346 kB/s | **~3 min 13 s** |
| LibreOffice (writer+core…) | 99,7 MB | 326 kB/s | **~5 min 06 s** |
| debian-keyring (pré-requisito Caddy) | 31,5 MB | 558 kB/s | **~56 s** |
| PostgreSQL 16 | 43,7 MB | 966 kB/s | **~45 s** |
| **Soma só mirror Ubuntu** | **~242 MB** | ~330 kB/s médio | **~12 min** |

Somam-se ainda **descompactação** (LibreOffice + toolchain geram milhares de arquivos), **gatilhos do dpkg** (`man-db`, `fontconfig`, `shared-mime-info`, `needrestart` após cada `apt install`), **3× `apt update`** (base, NodeSource, Caddy) e **initdb** do Postgres — facilmente **+5–8 min** num VPS com 1–2 vCPUs.

Node (38 MB) e Caddy binário vieram de CDN (**~8 MB/s**) — rápidos. O gargalo é **escolha de instalar stack pesada via apt do Ubuntu** num link lento para o mirror, não o Python/`vps.py`.

**Por que instalamos isso no bootstrap?**

- **LibreOffice** — conversão DOCX→PDF da minuta no servidor (`docx-para-pdf-local.ts`). ~100 MB, inevitável se quiser PDF local.
- **debian-keyring** — exigido pelo [repositório oficial do Caddy](https://caddyserver.com/docs/install) no Ubuntu (assinatura apt).
- **PostgreSQL** — banco na própria VPS.
- ~~**build-essential**~~ — removido; o app não compila módulos nativos no `npm ci`.

**Enxugar a etapa 5**

```bash
npm run subir -- --sem-libreoffice   # sobe o site ~5–8 min antes; depois na VPS:
# apt-get install -y libreoffice-writer-nogui --no-install-recommends
```

Segundo `subir` na mesma máquina: bootstrap **pula** quase tudo (`Node já instalado`, `Caddy já instalado`, …) — segundos.

**Espelho apt mais rápido** (mesmo datacenter do provedor) pode cortar os ~12 min de download pela metade; o script ainda não troca mirror automaticamente.

| Etapa | O quê | Ordem de grandeza |
|-------|--------|-------------------|
| **5 – bootstrap** | ~242 MB no Ubuntu + dpkg (1ª vez) | **~15–20 min** no seu cenário |
| **6 – deploy** | `npm ci` + `next build` (1 CPU) | **~5 min** |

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