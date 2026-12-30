# Google Docs — Termo de acordo e confissão da dívida

## Objetivo

Preencher no **Google Docs** os marcadores `[CREDOR_NOME]`, `[DEVEDOR_NOME]`, etc., com dados da proposta no sistema, sem salvar arquivo no servidor.

## Arquivos no repositório

| Arquivo | Uso |
| --- | --- |
| `google-apps-script/termo-acordo-confissao-divida/Code.gs` | Código do projeto Apps Script |
| `google-apps-script/termo-acordo-confissao-divida/appsscript.json` | Manifesto (fuso, API Docs avançada) |
| `google-apps-script/termo-acordo-confissao-divida/cdp/` | Auxiliares opcionais (sync no editor Monaco via automação; não vão para o Google) |

## Instalação no documento

1. Abra o Google Docs **Termo de acordo e confissão da dívida** (modelo do escritório).
2. **Extensões** → **Apps Script**.
3. Apague o conteúdo padrão e cole o `Code.gs` do repositório.
4. Ícone **+** ao lado de **Serviços** → adicione **Google Docs API** (identificador `Docs`, v1).
5. Salve o projeto e **autorize** na primeira execução.
6. Recarregue o documento; deve aparecer o menu **Termo de acordo e confissão da dívida**.
7. **Configurar conexão com o sistema…** — URL pública do app e token (passo abaixo).
8. **Gerar PDF pelo sistema (etapa 2 da negociação):** **Implantar** → **Nova implantação** → tipo **Aplicativo da Web** → função `doPost`, executar como **Eu**, acesso **Qualquer pessoa**. A URL `/exec` deve estar em `MINUTA_GOOGLE_SCRIPT_WEB_APP_URL_PADRAO` (`src/server/services/minutas/modelo.ts`); token no servidor: `MINUTA_GOOGLE_SCRIPT_TOKEN`.
9. Habilite o manifesto `appsscript.json` no editor e mantenha os escopos `drive` e `documents` (ver pasta `google-apps-script/termo-acordo-confissao-divida/`). Execute **`autorizarEscoposMinuta`** uma vez para conceder acesso ao modelo no Drive.
10. Após alterar `Code.gs`, use **Gerenciar implantações** → **Nova versão** → **Implantar** (a URL `/exec` não muda). O `doPost` com `modo: "exportar"` (padrão) preenche uma cópia do modelo, compartilha com link de visualização e devolve `exportUrlDocx` / `exportUrlPdf` — o navegador baixa pelo endpoint nativo do Google Docs (`…/export?format=`), sem passar o arquivo pelo servidor.
11. **Cadastro de minutas no sistema:** a ação `listarModelosGoogleDocs` (`doPost` / `doGet` com `acao=listarModelosGoogleDocs`) lista Google Docs cujo **nome começa com `minuta`** (ex.: `minuta-oficial`) na conta que implantou o Apps Script. Sem uma nova versão implantada após atualizar o `Code.gs`, a tela Minutas não carrega a lista. Alternativa: projeto leve em `google-apps-script/listar-modelos-minuta/` (só listagem) implantado como outro aplicativo da Web; no servidor, `MINUTA_GOOGLE_DOCS_LIST_WEB_APP_URL` aponta para a URL `/exec` desse implantador (o token continua o mesmo).

## Servidor

Variável de ambiente (mesmo valor configurado no script):

```bash
MINUTA_GOOGLE_SCRIPT_TOKEN=<string longa aleatória>
# URL do web app: MINUTA_GOOGLE_SCRIPT_WEB_APP_URL_PADRAO em modelo.ts (não vai no .env)
```

Timeout das chamadas ao Apps Script: **10 minutos**, constante `MINUTA_GOOGLE_SCRIPT_TIMEOUT_MS` em `modelo.ts` (não vai no `.env`).

O token precisa ser o mesmo das propriedades do script (`COBRANCA_MINUTA_TOKEN`). No GitHub Actions, cadastre o secret `MINUTA_GOOGLE_SCRIPT_TOKEN`. Se a URL `/exec` mudar (nova implantação no Google), atualize `MINUTA_GOOGLE_SCRIPT_WEB_APP_URL_PADRAO` no repositório e faça deploy do app.

API usada pelo script (GET, header `Authorization: Bearer <token>`):

`/api/propostas/{id}/minuta/variaveis`

Query opcional: `primeiroVencimento=AAAA-MM-DD` para `[PRIMEIRO_VENCIMENTO]`; `vencimentoBoletoHonorarios=AAAA-MM-DD` para `[VENCIMENTO_BOLETO_HONORARIOS]` (item a). O CPF do advogado vem do cadastro do colaborador (`[ADVOGADO_CPF]`).

Resposta JSON:

- `propostaId`, `tituloModelo`
- `variaveis` — mapa chave → texto (substituição `[CHAVE]` via Docs API)
- Após gerar a cópia no Google, o **servidor** exporta o DOCX, **substitui a tabela do Anexo I** com todas as linhas de `anexoComposicaoDebitos` (correção no Node, independente do layout do script) e devolve DOCX/PDF ao usuário. Para PDF, o servidor reenvia o **mesmo DOCX** (`modo: importardocx`) e o script converte com `getAs(PDF)` — **não** repreenche o modelo no Google Docs (isso gerava `R$$`, `$128/12` e nome do advogado duplicado). Exige **Drive** no Apps Script.
- `anexoComposicaoDebitos` — linhas e totais do **Anexo I** (Venc., Comp., Cód. [vazio por ora], Descrição, Valor, Juros, Multa, Atualiz., Honor., Total — valores sem `R$`; fonte Arial 5 pt no Google Docs), inserida no marcador `[ANEXO_COMPOSICAO_DEBITOS]`. Os lançamentos são os **débitos vinculados à proposta** (`debito_ids_json` / `proposta_negociacao_debito`); sem vínculo, caem nos débitos em aberto da unidade.

O modelo pode ter a **tabela de exemplo já formatada** (faixa cinza do anexo montada pelo servidor: **identificação da unidade - NOME DO CONDÔMINO**, sem a palavra «UNIDADE»; colunas Venc.…Total e linha Total) **ou** apenas o marcador `[ANEXO_COMPOSICAO_DEBITOS]`. Quando a tabela do modelo existe e a proposta tem **no máximo** o mesmo número de linhas de débito que o modelo (em geral 1–2 de exemplo), o script só troca os textos e preserva cores, bordas e mesclas. Se há **mais débitos vinculados** do que linhas de exemplo, o script **remove essa tabela e monta outra** com todas as linhas do payload (evita ficar só com as linhas antigas e o Total certo). Sem tabela, ele insere uma nova com o layout do repositório. Após reimplantar, o `build` na resposta do Apps Script deve conter `anexo-recriar-acima-modelo-v28-2026-12-16`.

**Sincronizar o editor do Apps Script** com o repositório: copie o conteúdo de `google-apps-script/termo-acordo-confissao-divida/Code.gs` ou execute no console do editor (Monaco) o conteúdo de `google-apps-script/termo-acordo-confissao-divida/cdp/cdp-sync-expr.txt` (usa `decodeURIComponent(escape(atob(...)))` para preservar acentos em UTF-8; não use só `atob` + `setValue`). Reimplante o aplicativo da Web depois de alterar `doPost`.

O documento não pode ser um termo já preenchido de outro caso (texto fixo). Troque credor, devedor, valores e datas pelos marcadores `[CREDOR_NOME]`, `[DEVEDOR_NOME]`, `[VALOR_NEGOCIADO]`, etc., conforme a lista em **Minutas** no sistema. Use linguagem neutra com **(a)** no corpo do termo (ex.: `O(A) CONDÔMINO(A) DEVEDOR(A)`, `CONDÔMINO(A) DEVEDOR(A)` na assinatura, `residente e domiciliado(a) na`). A geração no servidor e o menu «Templateizar modelo» convertem rótulos antigos para esse padrão.

Exemplo no **Termo de acordo extrajudicial e confissão de dívida**:

| Trecho fixo no modelo (exemplo) | Marcador |
| --- | --- |
| Nome do condomínio no texto | `[CREDOR_NOME]` |
| Faixa do topo (unidade - condomínio) | `[UNIDADE_TITULO]` |
| Valor da dívida (R$) e, entre parênteses, por extenso | `[VALOR_NEGOCIADO]` e `[VALOR_NEGOCIADO_EXTENSO]` |
| Tabela «Anexo I - Composição do débito» (apague a tabela de exemplo) | Somente `[ANEXO_COMPOSICAO_DEBITOS]` |
| Entrada (item a) | `[VALOR_ENTRADA]` e `[VALOR_ENTRADA_EXTENSO]` |
| Boleto honorários (item a) | `[ADVOGADO_CPF]`, `com vencimento para o dia [VENCIMENTO_BOLETO_HONORARIOS]` (não use `com $` antes do marcador) |
| Parcelas e valor (item b) | `[QTD_PARCELAS]`, `[QTD_PARCELAS_EXTENSO]`, `[VALOR_PARCELA]`, `[VALOR_PARCELA_EXTENSO]` |
| Dia fixo das parcelas mensais (item b, ex. «todo dia 20») | `todo dia [DIA_VENCIMENTO_PARCELAS]` |
| Período das competências na cláusula (ex. junho/2026 a setembro/2026) | `[PERIODO_DEBITOS]` |

Frase sugerida do **item (b)** no modelo:

`Mais [QTD_PARCELAS] ([QTD_PARCELAS_EXTENSO]) parcelas no valor de [VALOR_PARCELA] ([VALOR_PARCELA_EXTENSO]) CONDOMÍNIO CREDOR, a ser recebido por meio de boletos bancários, com o vencimento para todo dia [DIA_VENCIMENTO_PARCELAS] dos meses subsequentes.`

(O valor numérico em negrito é aplicado pelo script após o preenchimento.)

Cada marcador deve estar em **um único trecho contínuo** no Google Docs (sem quebrar formatação no meio do `[...]`), senão a substituição pode falhar.

Usuários logados no sistema podem chamar a mesma URL com cookie de sessão (teste no navegador).

## Uso na negociação

1. No sistema: **Negociações** → proposta → **Minuta** → copie o **ID da proposta**.
2. No Google Docs: menu **Termo de acordo e confissão da dívida** → **Preencher com dados da proposta**.
3. Cole o ID; informe o primeiro vencimento e o vencimento do boleto de honorários, se o modelo usar esses campos.
4. Se o texto ainda mostrar exemplos fixos (CPF, datas, parcelas): sincronize o `Code.gs` do repositório no Apps Script, **Implantar → Nova versão**, e no Docs use **Colocar marcadores nos itens (a) e (b)** ou **Templateizar modelo padrão no Drive** (altera o arquivo modelo no Drive). O preenchimento usa a **Google Docs API** (`replaceAllText`) para valores em negrito; o alerta deve mostrar build `v13-docs-api-pagamento-…`.
5. Revise o termo no Docs antes de enviar.

## Marcadores suportados

Os mesmos de `src/server/services/minutas/modelo.ts` (`MARCADORES_MINUTA`) e `variaveis.ts` (formato `[NOME_DA_CHAVE]` no documento).