# Deploy

Um único arquivo Python: **`deploy/vps.py`**.

## No seu PC

```bash
npm run vps:subir    # VPS nova
npm run vps:push     # atualizar
py deploy/vps.py sync | status | preflight
```

Config em **`.env`** na raiz do projeto.

## Na VPS

```bash
python3 deploy/vps.py remote bootstrap
python3 deploy/vps.py remote deploy
python3 deploy/vps.py remote git-sync
```

O passo `remote` executa o bash embutido no mesmo `vps.py` (bootstrap, migrate, build, units systemd em `/etc/systemd/system/`).

Seed do banco: `npx prisma db seed` (ver `prisma/seed.ts`).