# Cobrança condominial

Sistema de cobrança condominial (Next.js 16, TypeScript, Tailwind). Documentação funcional em [`docs/README.md`](docs/README.md).

## Desenvolvimento

```bash
npm install
cp .env.example .env   # se ainda não existir
npx prisma migrate dev
npm run dev
```

Um único **`.env`** na raiz: desenvolvimento local e deploy (`npm run vps:push` envia esse arquivo para a VPS). Modelo: `.env.example`. Ver [`docs/stack.md`](docs/stack.md).

Comandos do `package.json`: **`dev`**, **`build`**, **`start`**, **`test`**, **`vps:subir`**, **`vps:push`**. Deploy: um arquivo [`deploy/vps.py`](deploy/README.md). Banco: `npx prisma …`.

## Testes

Os testes **não** dependem de credenciais reais nem de serviços externos. Usam o seed fictício de `src/data/catalogo.ts` e a senha de demonstração `12345` (hash bcrypt no seed).

`npm test` — unitários + integração (fluxos, permissões, indicadores).

Variáveis usadas nos testes de integração (defaults embutidos se ausentes):

- `NODE_ENV=test`
- `AUTH_SECRET` com pelo menos 32 caracteres

Roteiro manual complementar (login pela UI, navegação): [`docs/testes/roteiro-qa-t21.md`](docs/testes/roteiro-qa-t21.md).
