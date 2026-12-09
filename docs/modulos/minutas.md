# Minutas de acordo

## Objetivo

Cadastrar qual modelo de termo usar (**padrão** ou **por condomínio**) e gerar o **PDF** do acordo nas negociações, fiel ao layout do escritório (logo, tabela de composição, cláusulas, rodapés em duas páginas).

## Conexões

- **Mapa:** [mapa-do-projeto.md](../mapa-do-projeto.md)
- **Negociações:** [negociacoes.md](negociacoes.md) — botão **Minuta** na proposta
- **Banco:** [banco.md](../banco.md) — `agreement_minuta_template`, `negotiation_proposal.minuta_pdf`
- **Referência visual:** `data/minutas/termo-acordo-modelo-referencia.pdf` (arquivo do escritório)

## Rotas e telas

| Rota | Descrição |
| --- | --- |
| `/minutas` | Listagem em cards |
| `/minutas/nova` | Cadastro do vínculo (título, tipo, padrão / condomínios) |
| `/minutas/[id]/editar` | Edição dos metadados do modelo |

Arquivos: `src/app/(pages)/minutas/*`, `src/components/minutas/minuta-editor-page.tsx`, `src/server/services/minutas/gerar-pdf-termo-acordo.ts`.

## Permissões

| Ação | Permissão |
| --- | --- |
| Listar / consultar modelos | `minutas.ler` |
| Criar | `minutas.criar` |
| Editar | `minutas.editar` |
| Excluir | `minutas.excluir` |

Geração e download na proposta usam `negociacoes.ler` / `negociacoes.editar` (ou equivalentes de atendimentos).

## API

| Método | Path | Descrição |
| --- | --- | --- |
| GET/POST | `/api/minutas` | Listar / criar vínculo de modelo |
| GET/PATCH/DELETE | `/api/minutas/[id]` | CRUD metadados |
| GET | `/api/propostas/[id]/minuta` | Gera PDF (base64 na resposta JSON) |
| PATCH | `/api/propostas/[id]/minuta` | Salva `minuta_pdf` na proposta (body `pdfBase64`) |
| GET | `/api/propostas/[id]/minuta/download` | Download `application/pdf` (`?salva=1` usa versão salva) |

## Regras

1. No máximo **uma** minuta `padrao`; minuta padrão **não** aceita lista de condomínios.
2. Tipo `termo_acordo_extrajudicial` usa o gerador **pdfmake** no servidor — não há editor HTML.
3. A tabela **Anexo I – Composição do débito** é montada com os débitos vinculados à proposta (colunas Venc., Comp., Cód., Descrição, Valores, Total).
4. Resolução na proposta: minuta específica do condomínio; senão minuta padrão.
5. Ao **Salvar PDF** na negociação, o binário fica em `minuta_pdf`; o operador também recebe o download.

## Stack PDF

- Biblioteca: **pdfmake** (`src/server/services/minutas/gerar-pdf-termo-acordo.ts`)
- Logo: `data/minutas/daniel-jorge-advocacia-logo.png`
- Variáveis: `src/server/services/minutas/preencher-variaveis.ts` + `contexto-pdf-termo.ts`