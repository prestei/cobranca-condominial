# Minutas de acordo

## Objetivo

Listar os **Google Docs** já existentes na conta do escritório e configurar qual usar nas negociações (**padrão** ou **por condomínio**). Não há “criação” de minuta no sistema — o documento vive no Drive; aqui só se define o uso. O texto e as variáveis são editados **somente no Google Docs** (incluindo Apps Script do escritório).

## Conexões

- **Mapa:** [mapa-do-projeto.md](../mapa-do-projeto.md)
- **Negociações:** [negociacoes.md](negociacoes.md) — ação **Minuta** na proposta (abre o link do modelo)
- **Banco:** [banco.md](../banco.md) — `agreement_minuta_template`

## Rotas e telas

| Rota | Descrição |
| --- | --- |
| `/minutas` | Listagem dos documentos do Drive; **Configurar uso** / **Configurar padrão** abrem sheet lateral |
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
| GET | `/api/minutas` | Listar documentos do Drive + vínculos no banco |
| GET | `/api/minutas/google-docs` | Listar Google Docs no Drive (via Apps Script) |
| POST | `/api/minutas/vincular` | Salvar configuração (tipo, padrão, condomínios) para um documento do Drive |
| DELETE | `/api/minutas/vincular?googleDocumentId=` | Desvincular (remove só do sistema) |
| POST | `/api/minutas` | Legado — preferir vincular |
| GET/PATCH | `/api/minutas/padrao` | Minuta padrão |
| GET/PATCH/DELETE | `/api/minutas/[id]` | CRUD metadados |
| GET | `/api/propostas/[id]/minuta` | Modelo resolvido + URL do Google Docs |
| GET | `/api/propostas/[id]/minuta/export` | JSON com `exportUrl` / `editUrl` (download nativo `docs.google.com/…/export`) |
| GET | `/api/propostas/[id]/minuta/download` | Redireciona para `exportUrl` (`formato=docx` padrão ou `pdf`) |
| GET/PUT/DELETE | `/api/minutas/integracao-clicksign` | Token e representante do escritório ([clicksign.md](clicksign.md)) |
| GET/POST | `/api/propostas/[id]/minuta/assinatura-clicksign` | Consultar ou enviar minuta para assinatura eletrônica |

## Regras

1. No máximo **uma** minuta padrão; minuta padrão **não** aceita lista de condomínios.
2. Cada modelo guarda `google_document_id` (extraído do link colado no cadastro).
3. Resolução na proposta: minuta específica do condomínio; senão minuta padrão.
4. O termo é gerado **no servidor**: exporta o modelo do Drive como DOCX, preenche `[MARCADORES]`, monta o Anexo I e devolve DOCX/PDF. O arquivo **não** fica salvo no servidor.

## Stack

- Cadastro: `agreement_minuta_template.google_document_id` (modelo editável no Google Docs)
- Geração: Node (`montarMapaVariaveisMinuta` em `variaveis.ts` + pipeline em `docx.ts`: docxtemplater, anexo I). **DOCX** sai direto do servidor; **PDF** converte **esse mesmo DOCX** (`modo: importardocx` no Apps Script, `DriveApp.getAs(PDF)`), sem repreencher o modelo no Google Docs.
- Apps Script: opcional — só [listagem de modelos no Drive](minutas-google-script.md), não entra na geração do termo

## API (dados para o script)

| Método | Path | Auth |
| --- | --- | --- |
| GET | `/api/propostas/[id]/minuta/variaveis` | Sessão ou `Bearer` + `MINUTA_GOOGLE_SCRIPT_TOKEN` |

## Desenvolvimento local

1. Postgres rodando e `npm run db:migrate` (migration `minuta_google_docs`).
2. Reinicie `npm run dev` após migrate — o cliente Prisma precisa ver `google_document_id`.
3. `.env`: `MINUTA_GOOGLE_SCRIPT_TOKEN` para testar a rota de variáveis com Bearer (o proxy libera essa rota sem cookie de sessão).
4. Clicksign: ver [clicksign.md](clicksign.md).