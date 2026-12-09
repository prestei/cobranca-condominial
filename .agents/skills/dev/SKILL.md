---
name: dev
description: Desenvolvimento no repositório — correções e funcionalidades com diff mínimo, pt-BR e padrões existentes. Use em qualquer alteração de código no projeto.
---

# dev

Skill única do repositório. Prioridade: **menor diff correto**, **zero poluição**, **fidelidade ao que já existe**.

## Princípios (invioláveis)

1. **Escopo mínimo** — Alterar só o necessário. Sem refatoração de brinde, sem reformatar arquivo inteiro.
2. **Sem arquivos desnecessários** — Estender o arquivo existente; não criar utilitário, hook ou componente solto se o módulo já tem padrão.
3. **Código mínimo** — Lógica direta no fluxo. **Não extrair micro funções** (uma–duas linhas, wrappers que só repassam). Extraia só com repetição não trivial no mesmo módulo ou ilegibilidade real.
4. **Português** — UI, mensagens, validação e documentação em **pt-BR**. Código: seguir o arquivo vizinho.
5. **Padrão do projeto** — Copiar estilo, imports, tipos e erros do trecho mais parecido.
6. **Não poluir** — Sem dependência nova, `utils/` genérico, barrel `index.ts`, comentários óbvios ou tipos duplicados em `src/shared/types/`.
7. **Cópia de produto** — Texto voltado ao usuário do sistema (UI, toast, tooltip, `title`/`description`, ajuda inline, mensagens de API expostas ao cliente) é **linguagem de negócio**, curta e acionável. **Nunca** embutir contexto técnico nem “justificar” estado, bloqueio ou pendência.

## Texto de produto (inviolável)

Aplica-se a qualquer string que o operador final vê na interface.

**Proibido** (salvo pedido **explícito** do usuário para incluir isso):

- Instruções de deploy, publicação de API, repositório ou serviço externo.
- Caminhos de rota (`/api/...`), nomes de pacote, repo ou ambiente (`whatsapp-assistant`, `.env`, `META_*`, `WHATSAPP_*`, etc.).
- Explicações do tipo “ainda não disponibiliza”, “falta implementar no X”, “configure Y no servidor”.
- Hipóteses, cenários alternativos ou parágrafos que educam o desenvolvedor dentro da UI.
- Concatenar motivo técnico “porque” o botão está desabilitado — só o que o operador pode **fazer** (ex.: falar com quem administra o escritório).

**Permitido / padrão:**

- Indisponível ou não configurado → mensagem neutra e curta (ex.: “Integração indisponível. Peça ao administrador do escritório.”).
- Sem permissão → citar **permissão ou cargo** em termos de negócio, não variável de ambiente.
- Detalhe técnico (causa, passos de infra, contrato entre serviços) → **`docs/modulos/<slug>.md`** ou na conversa com o solicitante **somente quando ele pedir**.

Ao alterar fluxos existentes que já violam esta regra, **substituir** o texto técnico por cópia de produto; não copiar o anti-padrão para código novo.

## Antes de escrever código

1. **`docs/stack.md`** — pastas, aliases, `strict`, sem `any`.
2. **`docs/mapa-do-projeto.md`** + **`docs/modulos/<slug>.md`** do módulo.
3. **Grep** no mesmo fluxo (`src/app/(pages)/`, `src/components/`, `src/server/`).
4. Escopo: o que muda e o que **não** muda.

Perguntar ao usuário só se a ambiguidade mudar comportamento e não estiver nos docs.

## Onde colocar cada coisa

| Camada | Caminho | Regra |
| --- | --- | --- |
| Rotas e API | `src/app/` | Páginas em `(pages)/`; API em `api/`. Padrão do vizinho (`route.ts`, `page.tsx`). |
| UI global | `src/components/ui/` | Só se **≥2 módulos** precisarem. |
| Layout | `src/components/layout/` | Não alterar sem impacto global. |
| Módulo | `src/components/<modulo>/` | Telas e painéis específicos. |
| Servidor | `src/server/` | Regra crítica no servidor; cliente é UX. |
| Tipos | `src/shared/types/` | Contratos; sem lógica pesada. |

UI: tokens em `src/styles/globals.css`; primitivos em `docs/design-system.md` → `@/components/ui/...`.

## Arquivo novo?

**Criar** só para rota/API nova, componente que não cabe no arquivo atual, ou migration/serviço já previsto no módulo.

**Não criar:** `helpers.ts` local, testes não pedidos, README solto, nova skill.

## Implementação

- TypeScript `strict`; `unknown` + narrowing.
- API: status e JSON como rotas irmãs; erros em pt-BR.
- Banco: migration só com schema real → **`docs/banco.md`**.
- Permissões: **`docs/regra-negocio.md`** + checagem no servidor.
- Bugs: investigar causa; regra de negócio nunca só no cliente.
- UI: referência visual = especificação; reutilizar `ui/` e tokens.
- Integrações: seguir módulo `docs/modulos/integracao-*.md` existente.
- Performance: mudar só o gargalo comprovado; SQL e paginação como listagens irmãs.

## Documentação (mesma entrega se mudar contrato)

Hub: **`docs/mapa-do-projeto.md`**. Slugs oficiais: `dashboard`, `condominios`, `unidades`, `debitos`, `atendimentos`, `importacoes`, `relatorios`, `usuarios`, `cargos`, `auditoria`, `integracao-superlogica` (e `integracao-<nome>` se aplicável).

| Mudança | Arquivo |
| --- | --- |
| Módulo (rotas, API, fluxo) | `docs/modulos/<slug>.md` + **Conexões** |
| Aresta entre módulos / rotas | `docs/mapa-do-projeto.md` |
| Módulo novo | `docs/modulos/README.md` |
| Regra ou permissão global | `docs/regra-negocio.md` |
| Schema | `docs/banco.md` |
| Componente UI global | `docs/design-system.md` |

Sem doc obrigatória quando o comportamento documentado não mudou (ajustar doc só se estava errada).

## Validação

- `npm run build` / `npm run lint` / testes existentes quando couber.
- Fluxo alterado exercitado; diff sem arquivos fora do escopo.

## Entrega (curta)

Pedido × feito; arquivos; docs tocados; comandos e resultado; sugestões fora do escopo **sem implementar**.

Na resposta ao solicitante: **sem** blocos justificando decisões, arquitetura ou “por que não deu” — a menos que ele peça explicitamente. Não repetir na conversa strings técnicas que foram removidas da UI.

## Anti-padrões

- Micro funções e abstração antes da segunda repetição real.
- Duplicar `ui/` com Tailwind local.
- Alterar `globals.css` / `app-shell` / `ui/button.tsx` por causa de uma tela.
- Strings de produto em inglês.
- Tooltip, toast ou motivo de botão desabilitado com API, `.env`, deploy ou status interno de outro serviço.
- Justificar bloqueio na UI com hipótese (“se o assistente…”, “publique…”, “META_* pode estar…”).