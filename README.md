# Cobrança condominial

Sistema de cobrança condominial (Next.js 16, TypeScript, Tailwind). Documentação funcional em [`docs/README.md`](docs/README.md).

## Desenvolvimento

```bash
npm install
cp .env.example .env   # se ainda não existir
npx prisma migrate dev
npx prisma db seed
npm run dev
```

Um único **`.env`** na raiz: desenvolvimento local e deploy (`npm run vps:push` envia esse arquivo para a VPS). Modelo: `.env.example`. Ver [`docs/stack.md`](docs/stack.md).

Comandos do `package.json`: **`dev`**, **`build`**, **`start`**, **`test`**, **`vps:subir`**, **`vps:push`**, **`vps:env`**. Deploy: [`deploy/vps.py`](deploy/vps.py) (na VPS: `python3 deploy/vps.py remote deploy`). Detalhes em [`docs/stack.md`](docs/stack.md#produção-vps). Banco: `npx prisma …`.

## Testes

Os testes **não** dependem de credenciais reais nem de serviços externos. Usam o catálogo fictício em `src/test/fixtures/catalogo-integracao.ts` (memória) e a senha `12345`. Colaboradores reais do ambiente vêm de `prisma/seed.ts`.

`npm test` — unitários + integração (fluxos, permissões, indicadores).

Variáveis usadas nos testes de integração (defaults embutidos se ausentes):

- `NODE_ENV=test`
- `AUTH_SECRET` com pelo menos 32 caracteres

Roteiro manual complementar (login pela UI, navegação): [`docs/testes/roteiro-qa-t21.md`](docs/testes/roteiro-qa-t21.md).
