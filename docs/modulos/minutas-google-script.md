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
8. **Gerar PDF pelo sistema (etapa 2 da negociação):** **Implantar** → **Nova implantação** → tipo **Aplicativo da Web** → função `doPost`, executar como **Eu**, acesso **Qualquer pessoa**. Copie a URL de execução para `MINUTA_GOOGLE_SCRIPT_WEB_APP_URL` no servidor (mesmo token `MINUTA_GOOGLE_SCRIPT_TOKEN`).
9. Habilite o manifesto `appsscript.json` no editor e mantenha os escopos `drive` e `documents` (ver pasta `google-apps-script/termo-acordo-confissao-divida/`). Execute **`autorizarEscoposMinuta`** uma vez para conceder acesso ao modelo no Drive.
10. Após alterar `Code.gs`, use **Gerenciar implantações** → **Nova versão** → **Implantar** (a URL `/exec` não muda). O `doPost` responde JSON com `pdfBase64`; o servidor decodifica e entrega o PDF ao navegador.

## Servidor

Variável de ambiente (mesmo valor configurado no script):

```bash
MINUTA_GOOGLE_SCRIPT_TOKEN=<string longa aleatória>
```

API usada pelo script (GET, header `Authorization: Bearer <token>`):

`/api/propostas/{id}/minuta/variaveis`

Query opcional: `primeiroVencimento=AAAA-MM-DD` para `[PRIMEIRO_VENCIMENTO]`.

Resposta JSON:

- `propostaId`, `tituloModelo`
- `variaveis` — mapa chave → texto (substituição `[CHAVE]` via Docs API)
- `anexoComposicaoDebitos` — linhas e totais do **Anexo I** (mesmo layout do relatório de inadimplência **com composição**: Venc., Comp., Cód., Descrição, Valor, Juros, Multa, Atualiz., Honor., Total; fonte 7,5 pt no Google Docs), inserida no marcador `[ANEXO_COMPOSICAO_DEBITOS]`

No modelo, deixe **somente** o texto `[ANEXO_COMPOSICAO_DEBITOS]` onde deve entrar a tabela (o script remove o marcador, apaga tabelas de exemplo abaixo do anexo e insere a tabela formatada). Após preencher, o alerta do menu mostra `Build script: anexo-composicao-v2-…` — se não aparecer, o código no Google ainda está desatualizado.

**Sincronizar o editor do Apps Script** com o repositório: copie o conteúdo de `google-apps-script/termo-acordo-confissao-divida/Code.gs` ou execute no console do editor (Monaco) o conteúdo de `google-apps-script/termo-acordo-confissao-divida/cdp/cdp-sync-expr.txt`. Reimplante o aplicativo da Web depois de alterar `doPost`.

O documento não pode ser um termo já preenchido de outro caso (texto fixo). Troque credor, devedor, valores e datas pelos marcadores `[CREDOR_NOME]`, `[DEVEDOR_NOME]`, `[VALOR_NEGOCIADO]`, etc., conforme a lista em **Minutas** no sistema.

Exemplo no **Termo de acordo extrajudicial e confissão de dívida**:

| Trecho fixo no modelo (exemplo) | Marcador |
| --- | --- |
| Nome do condomínio no texto | `[CREDOR_NOME]` |
| Linha «UNIDADE … - CONDOMÍNIO …» no topo e título do Anexo I | `[UNIDADE_TITULO]` |
| Valor da dívida (R$) e, entre parênteses, por extenso | `[VALOR_NEGOCIADO]` e `[VALOR_NEGOCIADO_EXTENSO]` |
| Tabela «Anexo I - Composição do débito» (apague a tabela de exemplo) | Somente `[ANEXO_COMPOSICAO_DEBITOS]` |
| Entrada (item a) | `[VALOR_ENTRADA]` e `[VALOR_ENTRADA_EXTENSO]` |
| Parcelas e valor (item b) | `[QTD_PARCELAS]`, `[QTD_PARCELAS_EXTENSO]`, `[VALOR_PARCELA]`, `[VALOR_PARCELA_EXTENSO]` |

Cada marcador deve estar em **um único trecho contínuo** no Google Docs (sem quebrar formatação no meio do `[...]`), senão a substituição pode falhar.

Usuários logados no sistema podem chamar a mesma URL com cookie de sessão (teste no navegador).

## Uso na negociação

1. No sistema: **Negociações** → proposta → **Minuta** → copie o **ID da proposta**.
2. No Google Docs: menu **Termo de acordo e confissão da dívida** → **Preencher com dados da proposta**.
3. Cole o ID; informe o primeiro vencimento se o modelo usar esse campo.
4. Revise o termo no Docs antes de enviar.

## Marcadores suportados

Os mesmos de `src/server/services/minutas/marcadores.ts` e `preencher-variaveis.ts` (formato `[NOME_DA_CHAVE]` no documento).