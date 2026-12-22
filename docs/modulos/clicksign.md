# Clicksign — assinatura da minuta

## Objetivo

Gerar o **PDF da minuta** e o envelope na [Clicksign](https://app.clicksign.com) com **um documento** por proposta e **dois signatários** no mesmo arquivo: condômino (devedor) e representante do escritório.

**Comunicação:** convite e lembrete do condômino ficam em `none` (`remind_interval: null` no envelope). O link de assinatura é repassado **manualmente** (ex.: WhatsApp). No signatário do condômino, o e-mail enviado à Clicksign é sempre o **do representante do escritório** salvo em `app_settings` (Minutas → Configurar assinatura), independente do cadastro da unidade — só para a API aceitar o signatário; sem convite automático ao cliente.

## Configuração

| Onde | O quê |
| --- | --- |
| `/minutas` → **Configurar assinatura** | Access token (produção), nome e e-mail do representante do escritório |
| Painel Clicksign → Configurações → API | Gerar token; **salvar o e-mail** do usuário da API (obrigatório antes do token funcionar) |

Credenciais ficam em `app_settings` (`minutas_integracao_clicksign`), não no `.env`.

Código isolado em [`src/server/services/integracao-clicksign/`](../../src/server/services/integracao-clicksign/) (`index.ts` + `servico.ts`).

## Documento no envelope

Não é necessário cadastrar **modelo de documento** no painel da Clicksign. O fluxo usa `POST …/envelopes/{id}/documents` com **`content_base64`** (`data:application/pdf;base64,…`) do PDF gerado a partir da minuta do sistema (Google Docs do escritório → DOCX/PDF no servidor). A API **não** usa o campo `template` nem `content_url` da Clicksign.

## Uso na negociação (etapa 2)

Com proposta **Aceita**, no passo **Envio dos documentos**:

1. **Baixar minuta** (DOCX/PDF) — só no computador do usuário.
2. **Gerar link Clicksign** — na interface, **o mesmo passo do Baixar minuta**: `GET …/minuta/download?formato=pdf` (gera o PDF e grava em `temp/clicksign-minuta/`); em seguida `POST …/assinatura-clicksign` só envia esse PDF à API (envelope + base64 + signatários) e monta os links localmente. Chamadas diretas à API sem o download antes ainda geram o PDF pelo mesmo serviço. `regenerar: true` apaga o temp.

Reenvio sem `regenerar` devolve os links já salvos na proposta. Novo envelope só com `regenerar: true` no `POST`.

Os links manuais usam o formato da API v3 (notarial): `…/notarial/widget/signatures/{signer_id}/redirect` (o path antigo `/sign/{uuid}` leva à página 404).

Em testes repetidos, a API pode responder **HTTP 429** (limite de taxa). O servidor reintenta algumas vezes com espera; se persistir, aguarde ~1 minuto antes de tentar de novo.

## API

| Método | Path | Descrição |
| --- | --- | --- |
| GET/PUT/DELETE | `/api/minutas/integracao-clicksign` | Token + representante do escritório |
| GET | `/api/propostas/[id]/minuta/assinatura-clicksign` | Status da integração e links já gerados |
| POST | `/api/propostas/[id]/minuta/assinatura-clicksign` | Envia minuta (body opcional: datas de vencimento, `regenerar`) |

Permissões: configuração `minutas.editar`; envio `negociacoes.ler` ou `atendimentos.ler` (igual ao download do termo).

## Banco

Colunas em `proposta_negociacao`: `minuta_clicksign_envelope_id`, `minuta_clicksign_documento_id`, `minuta_clicksign_signer_*`, `minuta_clicksign_link_*`, `minuta_clicksign_enviado_em`. Ver [banco.md](../banco.md).

## Referências

- [Primeiros passos](https://developers.clicksign.com/docs/primeiros-passos)
- [Guia de criação de envelopes](https://developers.clicksign.com/docs/guia-de-criacao-o-passo-a-passo-padrao)