# Minutas de acordo

## Objetivo

Cadastrar qual modelo de termo usar (**padrão** ou **por condomínio**) e gerar o **PDF** do acordo nas negociações, fiel ao layout do escritório (logo, tabela de composição, cláusulas, rodapés em duas páginas).

## Conexões

- **Mapa:** [mapa-do-projeto.md](../mapa-do-projeto.md)
- **Negociações:** [negociacoes.md](negociacoes.md) — botão **Minuta** na proposta
- **Banco:** [banco.md](../banco.md) — `agreement_minuta_template`, `negotiation_proposal.minuta_pdf`
- **PDF padrão de fábrica:** `data/minutas/termo-acordo-modelo-referencia.pdf` (termo Humaitá 132 do escritório; gravado no banco na primeira abertura)
- **Cabeçalho do PDF gerado:** `data/minutas/cabecalho-termo-acordo-referencia.png` (recorte fiel do modelo do escritório: marca, linha e título)

## Rotas e telas

| Rota | Descrição |
| --- | --- |
| `/minutas` | Listagem em cards |
| `/minutas/nova` | Redireciona para listagem (cadastro só por importação) |
| `/minutas/padrao/editar` | Minuta padrão de fábrica (seed da migration inicial) |
| `/minutas/[id]/editar` | Edição de minuta específica |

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
| GET | `/api/minutas` | Listar modelos |
| POST | `/api/minutas/importar` | Importar PDF (multipart) |
| GET | `/api/minutas/[id]/pdf` | PDF do modelo |
| GET | `/api/minutas/padrao/pdf` | PDF da minuta padrão |
| GET/PATCH | `/api/minutas/padrao` | Minuta padrão de fábrica (metadados) |
| GET/PATCH/DELETE | `/api/minutas/[id]` | CRUD minutas específicas |
| GET | `/api/minutas/preview-pdf` | Prévia PDF (dados de exemplo) no editor de minutas |
| GET | `/api/propostas/[id]/minuta` | Gera PDF (base64 na resposta JSON) |
| PATCH | `/api/propostas/[id]/minuta` | Salva `minuta_pdf` na proposta (body `pdfBase64`) |
| GET | `/api/propostas/[id]/minuta/download` | Download `application/pdf` (`?salva=1` usa versão salva) |

## Regras

1. No máximo **uma** minuta `padrao`; minuta padrão **não** aceita lista de condomínios.
2. O texto do termo é editado em **HTML** com marcadores `[CREDOR_NOME]` etc.; na negociação o PDF é montado a partir desse conteúdo (tabela de composição no marcador reservado). Opcionalmente ainda é possível **substituir PDF** importado com marcadores literais no arquivo.
3. A tabela **Anexo I – Composição do débito** é montada com os débitos vinculados à proposta (colunas Venc., Comp., Cód., Descrição, Valores, Total).
4. Resolução na proposta: minuta específica do condomínio; senão minuta padrão.
5. Ao **Salvar PDF** na negociação, o binário fica em `minuta_pdf`; o operador também recebe o download.

## Stack PDF

- Modelo: binário em `agreement_minuta_template.template_pdf` (ou referência em `data/minutas/termo-acordo-modelo-referencia.pdf` para a padrão sem upload)
- Variáveis: `preencher-pdf-minuta.ts` + `contexto-pdf-termo.ts` / `preencher-variaveis.ts`