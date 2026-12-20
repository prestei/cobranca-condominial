# Stack

A aplicação usa Next.js, TypeScript e Tailwind CSS.

| Peça | Versão | Função |
| --- | --- | --- |
| [Next.js](#nextjs) | 16.3.8 | Framework da aplicação |
| [TypeScript](#typescript) | 7.0.2 | Linguagem tipada |
| [Tailwind CSS](#tailwind-css) | 4.3.3 | Estilo |
| React | 19.3.0 | Biblioteca de interface usada pelo Next.js |
| Node.js | 26.10.0 | Ambiente de execução |

Todas estão na última versão estável publicada.

## Next.js

Next.js é o framework. Ele empacota React, o servidor de desenvolvimento, o build de produção e a compilação.

Nesta versão o servidor de desenvolvimento usa Turbopack. A configuração fica em `next.config.ts`, na raiz do projeto. O React que acompanha o framework é o 19.3.0, o mesmo número em `react` e `react-dom`.

## TypeScript

TypeScript acrescenta tipos ao JavaScript. O compilador deste projeto é o TypeScript 7.0.2, a porta nativa estável. Arquivos com JSX usam `.tsx`; os demais, `.ts`.

`tsconfig.json` segue o modelo que o Next.js gera, com `strict` ligado. O código da aplicação fica em `src/`: `src/app` (API e telas em `src/app/(pages)/`), `src/styles` (`globals.css`, `fonts/` self-hosted), `src/components` (`ui/` design system, `layout/` casca, pastas por módulo), `src/server` (serviços, repositórios, auth e banco), `src/shared` (`types/` só tipagem — DTOs e contratos de importação, dashboard, unidade, etc.; `lib/` e `constants/` com runtime). Catálogo operacional: tipos em `src/shared/types/catalog.ts`; funções, constantes e seed em `src/shared/lib/catalogo.ts` (alias `@/data/catalogo`). Os aliases `@/server/*` e `@/shared/*` apontam para essas pastas; imports legados `@/lib/*` e `@/data/catalogo` / `@/data/catalogo-store` ainda resolvem via `paths` no `tsconfig.json`.

`any` fica de fora. Valor de formato incerto entra como `unknown` e só é usado depois de estreitar o tipo.

## Tailwind CSS

Tailwind CSS 4.3.3 gera o CSS a partir de classes no código. O tema fica em CSS, com `tailwindcss` e `@tailwindcss/postcss` na mesma versão.

`postcss.config.mjs` na raiz registra o plugin:

```js
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
```

A folha global importa o Tailwind e declara os tokens em `@theme`:

```css
@import "tailwindcss";

@theme {
  --color-primary: #5448c2;
  --font-sans: "Inter", sans-serif;
  --radius-md: 0.5rem;
}
```

`@theme` publica variável CSS e utilitário ao mesmo tempo. `--color-primary` vira `bg-primary`, `text-primary` e `border-primary`. Os valores acima mostram o formato do token; a paleta do produto entra nesse bloco quando existir.

O gerador inclui no CSS só a classe escrita por extenso no fonte. O processamento acontece no build, junto com o Next.js.

## Encaixe

O Next.js compila e entrega a aplicação React. O TypeScript verifica o código nessa compilação. O Tailwind, no mesmo build, transforma as classes em CSS.

## Autenticação e sessão

| Peça | Pacote | Função |
| --- | --- | --- |
| Sessão assinada | `jose` | JWT em cookie HTTP-only `lc_session` |
| Senha | `bcryptjs` | Hash e verificação de senha de colaboradores |

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `AUTH_SECRET` | Produção | Segredo com pelo menos 32 caracteres para assinar a sessão. Em desenvolvimento, há fallback local documentado em `.env.example`. |
| `DATABASE_URL` | Quando usar PostgreSQL | URL `postgresql://…` do banco do projeto. Copie `.env.example` → `.env`. |
| `OPENROUTER_API_KEY` | Assistente de ajuda | Chave OpenRouter no servidor (`POST /api/ajuda/assistente`). Ver [ajuda-assistente](modulos/ajuda-assistente.md). |
| `OPENROUTER_MODEL` | Não | Modelo OpenRouter (padrão `google/gemini-2.5-flash-lite`). |

## Produção (VPS)

Deploy: **sem Docker** — Node 22, systemd (`cobranca-app`), Caddy, PostgreSQL local na VPS. Pasta `deploy/` tem só **`vps.py`** (entrypoint) e **`remote.sh`** (lógica na VPS; use sempre `vps.py remote …`).

| Comando | Uso |
|---------|-----|
| `npm run vps:subir` | **VPS zerada** → instala stack, clone, build, migrate, seed, HTTPS |
| `npm run vps:push` | Atualizar código + build na VPS |
| `npm run vps:env` | Reenviar `.env` da raiz para a VPS |
| `python3 deploy/vps.py status` | Saúde do serviço remoto |

Na VPS: `python3 deploy/vps.py remote deploy` (também `bootstrap`, `git-sync`, `sync-env`). Build em `.next-candidate`; cutover só com healthcheck. Auto-deploy: GitHub Actions em `main` e/ou timer `cobranca-auto-deploy` (units geradas no bootstrap). Windows: `pip install paramiko` para SSH.

### VPS nova (só IP, senha e domínio)

Na VPS você **não configura nada**. No PC, com Ubuntu/Debian limpo na VPS (root + senha SSH):

1. No registrador do domínio: **DNS A** de `@` e `www` → IP da VPS.
2. Tenha o **`.env` na raiz** preenchido (copie de `.env.example`); o subir envia esse arquivo para a VPS (sem `VPS_*`).
3. Repo privado: `GITHUB_DEPLOY_TOKEN` no `.env` se precisar.
4. Rode:

```bash
python3 deploy/vps.py subir 203.0.113.10 'senha-root' meudominio.com.br
# ou: npm run vps:subir -- --host 203.0.113.10 --password '…' --domain meudominio.com.br
```

O script atualiza `VPS_*`/domínio no `.env` local, envia o env para a VPS, instala stack, SSL, build, seed e timer Git. Só preenche no `.env` local o que estiver vazio (`AUTH_SECRET`, `POSTGRES_*`, …). Login: `prisma/seed.ts`.

## PostgreSQL (desenvolvimento)

PostgreSQL é **obrigatório** (sem Docker, sem `.data`, sem persistência só em memória).

```bash
cp .env.example .env
# Ajuste DATABASE_URL (Postgres nativo ou managed)
npx prisma migrate deploy   # CI / produção
# ou, em dev: npx prisma migrate dev
```

**Fonte da verdade = PostgreSQL via Prisma (tabelas normalizadas):**

- Schema e migrations: `prisma/schema.prisma` + `prisma/migrations/` (`npx prisma migrate deploy`).
- Leitura do catálogo para a UI: rotas `GET /api/catalog` e repositórios Prisma em `src/server/repositories/`.
- Importação: `saveImportConfirmationToPostgres` (Prisma, escopo parcial) em `src/server/repositories/catalog-bulk-persist.ts`; prévia/confirmação usam `loadCadastrosParaPipelineImportacao` (sem puxar o operacional inteiro para memória).
- Catálogo em memória **somente** no escopo da requisição de importação (validação); telas e APIs leem o PostgreSQL via repositórios.
- Identidade: tabelas `role` e `user` (CRUD e login via Prisma).
- Config app: `app_setting` (ex.: `distribuicao_automatica` em `src/lib/distribuicao/service.ts`; `alertas_prazo_inadimplencia` em `src/lib/notificacoes/alertas-prazo-inadimplencia-service.ts`; `disparo_whatsapp` em `src/server/services/integracao-whatsapp/config.ts`).
- Integração WhatsApp (opcional): `WHATSAPP_ASSISTANT_API_URL`, `WHATSAPP_ASSISTANT_INTEGRATION_SECRET` — ver [integracao-whatsapp.md](modulos/integracao-whatsapp.md).
- Não há mais `catalogo_snapshot`, `pool.ts`, `operacional-pg.ts` nem drivers raw `pg` no `src/`.
- Deploy: `deploy/vps.py` + Caddy/systemd — sem Docker. O deploy remoto só promove `.next` após build OK e restaura o artefato anterior se o healthcheck falhar.
- Anti-perda na importação: só upsert do escopo confirmado — nada apaga linhas existentes no banco.

Rotas: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`. Cadastro de unidades: `GET|POST /api/unidades`, `GET|PATCH|DELETE /api/unidades/[id]`, vínculos em `/api/unidades/[id]/vinculos`. Proteção de rotas em `src/proxy.ts` (convenção Proxy do Next.js 16). Tela de entrada: `/login`.

## Testes automatizados

| `npm test` | Unitários em `src/test/unit/**` + integração em `src/test/*.integracao.test.ts` (`tsx`). |

Importações (Ticket 03): arquivos temporários em `os.tmpdir()/lc-importacoes/` (não publicados via HTTP; `{uuid}.bin`, permissão `0600`, retenção 1 h com limpeza de órfãos). Nenhuma variável de ambiente extra. PDF de inadimplência: `pdftotext` quando disponível no servidor; senão `pdfjs-dist` (páginas separadas e ordem visual); fallback final FlateDecode. ZIP64 e macros em XLSX são recusados.

Detalhes e roteiro manual: [`README.md`](../README.md) e [`testes/roteiro-qa-t21.md`](testes/roteiro-qa-t21.md).

Credenciais de demonstração usam os e-mails de `catalogo.ts` e a senha inicial documentada no módulo [usuarios](modulos/usuarios.md). Persistência em PostgreSQL para `user` será ligada em tarefa posterior; o login valida o catálogo em memória no servidor.
