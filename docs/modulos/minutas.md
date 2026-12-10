# Minutas de acordo

## Objetivo

Cadastrar qual **Google Docs** usar como modelo de termo (**padrão** ou **por condomínio**). O texto e as variáveis são editados **somente no Google Docs** (incluindo Apps Script do escritório).

## Conexões

- **Mapa:** [mapa-do-projeto.md](../mapa-do-projeto.md)
- **Negociações:** [negociacoes.md](negociacoes.md) — ação **Minuta** na proposta (abre o link do modelo)
- **Banco:** [banco.md](../banco.md) — `agreement_minuta_template`

## Rotas e telas

| Rota | Descrição |
| --- | --- |
| `/minutas` | Listagem em cards; **Novo modelo** e **Configurar padrão** / **Editar cadastro** abrem sheet lateral |
| `/minutas/padrao/editar` | Redireciona para `/minutas?editar=padrao` (compatibilidade) |
| `/minutas/[id]/editar` | Redireciona para `/minutas?editar=<id>` (compatibilidade) |

## Permissões

| Ação | Permissão |
| --- | --- |
| Listar / consultar modelos | `minutas.ler` |
| Criar | `minutas.criar` |
| Editar cadastro | `minutas.editar` |
| Excluir | `minutas.excluir` |

## API

| Método | Path | Descrição |
| --- | --- | --- |
| GET | `/api/minutas` | Listar modelos |
| POST | `/api/minutas` | Criar modelo |
| GET/PATCH | `/api/minutas/padrao` | Minuta padrão |
| GET/PATCH/DELETE | `/api/minutas/[id]` | CRUD metadados |
| GET | `/api/propostas/[id]/minuta` | Modelo resolvido + URL do Google Docs |
| GET | `/api/propostas/[id]/minuta/export` | JSON com `exportUrl` / `editUrl` (download nativo `docs.google.com/…/export`) |
| GET | `/api/propostas/[id]/minuta/download` | Redireciona para `exportUrl` (`formato=docx` padrão ou `pdf`) |

## Regras

1. No máximo **uma** minuta padrão; minuta padrão **não** aceita lista de condomínios.
2. Cada modelo guarda `google_document_id` (extraído do link colado no cadastro).
3. Resolução na proposta: minuta específica do condomínio; senão minuta padrão.
4. O PDF do termo é gerado sob demanda (cópia do modelo no Google Drive + Apps Script); o arquivo **não** fica salvo no servidor.

## Stack

- Cadastro: `agreement_minuta_template.google_document_id`
- Preenchimento de variáveis: Google Docs + [Apps Script](minutas-google-script.md)

## API (dados para o script)

| Método | Path | Auth |
| --- | --- | --- |
| GET | `/api/propostas/[id]/minuta/variaveis` | Sessão ou `Bearer` + `MINUTA_GOOGLE_SCRIPT_TOKEN` |

## Desenvolvimento local

1. Postgres rodando e `npm run db:migrate` (migration `minuta_google_docs`).
2. Reinicie `npm run dev` após migrate — o cliente Prisma precisa ver `google_document_id`.
3. `.env`: `MINUTA_GOOGLE_SCRIPT_TOKEN` para testar a rota de variáveis com Bearer (o proxy libera essa rota sem cookie de sessão).