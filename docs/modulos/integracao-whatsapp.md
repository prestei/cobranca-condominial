# Integração WhatsApp (assistente + API oficial)

Conecta o sistema de cobrança ao projeto **whatsapp-assistant** para disparo automático via **template Meta**, com fila revisável em `/disparos-whatsapp` antes do envio.

## Sistemas

| Sistema | Papel |
|---------|--------|
| cobranca-condominial | Elegibilidade (prazo de inadimplência por condomínio), fila em revisão, aprovação, persistência |
| whatsapp-assistant | Conexão Meta, envio `sendTemplate`, limites de campanha |

## Variáveis de ambiente

### cobranca-condominial

| Variável | Descrição |
|----------|-----------|
| `WHATSAPP_ASSISTANT_API_URL` | Base da API do assistente (ex.: `https://app.exemplo/api`) |
| `WHATSAPP_ASSISTANT_INTEGRATION_SECRET` | Mesmo valor que `INTEGRATION_COBRANCA_SECRET` no assistente |
| `NEXT_PUBLIC_META_APP_ID` | App Meta para cadastro incorporado na tela de disparos |
| `NEXT_PUBLIC_META_EMBEDDED_CONFIG_ID` | Configuration ID do Embedded Signup |
| `NEXT_PUBLIC_META_GRAPH_VERSION` | Opcional (padrão `v25.0`) |
| `NEXT_PUBLIC_META_COEXISTENCE_ENABLED` | `0` ou `1` — coexistência com app Business |

### whatsapp-assistant

| Variável | Descrição |
|----------|-----------|
| `INTEGRATION_COBRANCA_SECRET` | Token Bearer para chamadas máquina-a-máquina |
| `INTEGRATION_COBRANCA_USER_ID` | UUID do usuário dono da conexão WhatsApp oficial |

## Endpoints do assistente

Autenticação: `Authorization: Bearer <secret>`.

| Método | Path | Uso |
|--------|------|-----|
| GET | `/api/integrations/cobranca/health` | Conexão oficial ativa |
| GET | `/api/integrations/cobranca/templates` | Templates aprovados |
| POST | `/api/integrations/cobranca/messages` | Envio em lote (`items[]`) |
| GET | `/api/integrations/cobranca/connection` | Status da conexão oficial |
| POST | `/api/integrations/cobranca/connection/signup/start` | Inicia cadastro pendente |
| POST | `/api/integrations/cobranca/connection/signup/progress` | Salva waba_id / phone_number_id |
| POST | `/api/integrations/cobranca/connection/signup/complete` | Troca code OAuth e conecta |
| POST | `/api/integrations/cobranca/connection/disconnect` | Desconecta |

## Conexão WhatsApp (neste sistema)

1. Em `/disparos-whatsapp`, painel **Conexão WhatsApp oficial** — cadastro incorporado Meta (`FB.login`).
2. O browser usa `NEXT_PUBLIC_META_*`; o servidor do cobrança chama o assistente (`/api/integracao-whatsapp/conexao/*` → `/api/integrations/cobranca/connection/*`).
3. Tokens e conexão ficam no assistente (`INTEGRATION_COBRANCA_USER_ID`); o escritório não acessa o painel do assistente para conectar.

## Fluxo operacional

1. Job horário (`job-candidatos.ts`) sincroniza candidatos se `disparo_whatsapp.ativo` em `app_setting`.
2. Candidato: débito em aberto da unidade na fila de cobrança com status de prazo `term_reached` ou `term_exceeded` (prazo do condomínio, padrão 60 dias).
3. Administradora revisa em `/disparos-whatsapp`, desmarca ou corrige telefone.
4. **Enviar selecionados** chama o assistente com template Meta e variáveis `nome`, `condominio`, `unidade`.
5. Idempotência: chave `whatsapp_disparo:{unidade}:{debito}:{diasPrazo}:prazo` — não reenvia após status `enviado`.

## API interna (cobrança)

| Método | Path | Permissão |
|--------|------|-----------|
| GET | `/api/integracao-whatsapp/disparos` | `disparos_whatsapp.ler` |
| PATCH | `/api/integracao-whatsapp/disparos/config` | `disparos_whatsapp.editar` |
| PATCH | `/api/integracao-whatsapp/disparos/itens` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp/disparos/sincronizar` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp/disparos/aprovar` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp/disparos/cancelar` | `disparos_whatsapp.editar` |
| GET | `/api/integracao-whatsapp/templates` | `disparos_whatsapp.ler` |
| GET | `/api/integracao-whatsapp/conexao` | `disparos_whatsapp.ler` |
| POST | `/api/integracao-whatsapp/conexao/iniciar` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp/conexao/progresso` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp/conexao/concluir` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp/conexao/desconectar` | `disparos_whatsapp.editar` |

## Código

- Módulo: `src/server/services/integracao-whatsapp/`
- Tabelas: `whatsapp_disparo_lote`, `whatsapp_disparo_item` (Prisma `WhatsappDisparoLote` / `WhatsappDisparoItem`)

## Erros conhecidos

| Código / situação | Comportamento |
|-------------------|---------------|
| Assistente desconectado | API retorna 409; UI exibe erro no envio |
| Secret inválido | 401 no assistente |
| Template não configurado | Bloqueio antes do envio na cobrança |
| `batch_limit_exceeded` | Lote truncado pelos limites diários do assistente |

**Não** registra palitagem nem atendimento automaticamente.