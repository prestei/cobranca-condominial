# Integração WhatsApp (assistente + API oficial)

Conecta o sistema de cobrança ao projeto **whatsapp-assistant** para disparo automático via **template Meta**, com fila revisável em `/disparos-whatsapp` antes do envio.

## Sistemas

| Sistema | Papel |
|---------|--------|
| cobranca-condominial | Cliente da API externa genérica do assistente; elegibilidade, fila em revisão, job local de candidatos |
| whatsapp-assistant | **Worker/API externa** WhatsApp (genérica): conexão Meta, templates, envio — sem fluxo de login do app do assistente |

## Variáveis de ambiente

### cobranca-condominial

| Variável | Descrição |
|----------|-----------|
| `WHATSAPP_ASSISTANT_API_URL` | Base do assistente **sem** `/api` no final (ex.: `https://assistente.prestei.com`) |
| `WHATSAPP_ASSISTANT_INTEGRATION_SECRET` | Mesmo valor que `WHATSAPP_INTEGRATION_SECRET` no assistente |

### whatsapp-assistant

| Variável | Descrição |
|----------|-----------|
| `WHATSAPP_INTEGRATION_SECRET` | Token Bearer para qualquer app cliente (M2M) |
| `WHATSAPP_INTEGRATION_USER_ID` | UUID do usuário técnico dono da conexão WhatsApp oficial |
| `INTEGRATION_COBRANCA_*` | Nomes legados — lidos como fallback se as variáveis acima estiverem vazias |
| `META_APP_ID` | App Meta para cadastro incorporado (`signup-config`) |
| `META_EMBEDDED_CONFIG_ID` | Configuration ID do Embedded Signup |
| `META_GRAPH_VERSION` | Opcional (padrão `v25.0`) |
| `META_COEXISTENCE_ENABLED` | `0` ou `1` — coexistência com app Business |

## API genérica no assistente (qualquer aplicação)

Autenticação: `Authorization: Bearer <WHATSAPP_INTEGRATION_SECRET>`.

Prefixo: **`/api/integrations/v1/whatsapp`**

| Método | Path (sufixo) | Uso |
|--------|------|-----|
| GET | `/health` | Conexão oficial ativa |
| GET | `/templates` | Lista templates (aprovados e pendentes) |
| POST | `/templates` | Envia corpo de mensagem para aprovação na Meta (`name`, `body`, `language`) |
| POST | `/messages` | Envio em lote (`items[]`) |
| GET | `/signup-config` | App/Config ID Meta para cadastro incorporado |
| GET | `/connection` | Status da conexão oficial |
| POST | `/connection/signup/start` | Inicia cadastro pendente |
| POST | `/connection/signup/progress` | Salva waba_id / phone_number_id |
| POST | `/connection/signup/complete` | Troca code OAuth e conecta |
| POST | `/connection/disconnect` | Desconecta |

Código no assistente: `src/server/integrations/external/`

## Conexão WhatsApp (módulo externo no cobrança)

1. Em `/disparos-whatsapp`, **Configuração → Conexão** (cadastro incorporado Meta, `FB.login`).
2. **Assistente:** API v1 acima (Bearer, sem sessão do app).
3. **Cobrança:** proxy com sessão `src/server/services/integracao-whatsapp-externa/` → `/api/integracao-whatsapp-externa/conexao/*` → assistente v1.
4. Tokens ficam no usuário `WHATSAPP_INTEGRATION_USER_ID` — não é necessário logar no painel do assistente.

## Fluxo operacional

1. Job horário (`job-candidatos.ts`) sincroniza candidatos se `disparo_whatsapp.ativo` em `app_setting` (ligado quando há ao menos um condomínio com `condominium.disparo_whatsapp_ativo` — aba **Condomínio ativo**).
2. Candidato: débito em aberto da unidade na fila de cobrança com prazo de inadimplência atingido ou ultrapassado (prazo do condomínio, padrão 60 dias). Na sincronização, unidades ainda em **Sem cobrança** com débito acima do prazo são promovidas para **Em cobrança** (mesmo gatilho da importação/débito manual).
3. Ao abrir `/disparos-whatsapp` (GET do painel), o sistema atualiza a fila com os elegíveis atuais (mesma regra do job e do botão de atualizar). A administradora revisa, desmarca ou corrige telefone. Condôminos sem número aparecem na fila desmarcados até informar um WhatsApp válido.
4. **Configuração → Mensagens:** processo `cobranca_prazo` (usado na fila), com selo de status (**Rascunho**, **Em aprovação**, **Aprovada**, **Recusada**). Use **Enviar para aprovação** mesmo sem alterar o texto sugerido (primeiro envio). Se o texto não bater com template **aprovado**, o cobrança chama `POST /templates` no assistente; fica **em aprovação** e **bloqueada** até a Meta responder (sincronização ao abrir `/disparos-whatsapp`). Recusa da Meta libera edição e novo envio.
5. **Enviar selecionados** exige mensagem **aprovada**; dispara pacotes de **até 25** mensagens ao assistente, com **5 minutos** entre pacotes, até esgotar os destinos marcados. Template Meta e variáveis `nome`, `condominio`, `unidade`.
6. Idempotência: chave `whatsapp_disparo:{unidade}:{debito}:{diasPrazo}:prazo` — não reenvia após status `enviado`.

## Worker externo (gateway no cobrança)

Outros sistemas podem chamar o **assistente** diretamente (recomendado) ou o **gateway** no cobrança (mesmo contrato v1):

| Opção | Base | Auth |
|-------|------|------|
| Assistente | `WHATSAPP_ASSISTANT_API_URL` | Bearer + `WHATSAPP_ASSISTANT_INTEGRATION_SECRET` |
| Cobrança (proxy) | URL do deploy do cobrança | Mesmo secret |

Gateway: `/api/integrations/v1/whatsapp/*` — `src/app/api/integrations/v1/whatsapp/[[...segments]]/route.ts`, liberado em `src/proxy.ts`.

## API interna (cobrança — sessão + permissão)

| Método | Path | Permissão |
|--------|------|-----------|
| GET | `/api/integracao-whatsapp/disparos` | `disparos_whatsapp.ler` |
| PATCH | `/api/integracao-whatsapp/disparos/config` | `disparos_whatsapp.editar` |
| PATCH | `/api/integracao-whatsapp/disparos/itens` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp/disparos/sincronizar` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp/disparos/aprovar` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp/disparos/cancelar` | `disparos_whatsapp.editar` |
| GET | `/api/integracao-whatsapp/templates` | `disparos_whatsapp.ler` |
| GET | `/api/integracao-whatsapp-externa/conexao` | `disparos_whatsapp.ler` |
| POST | `/api/integracao-whatsapp-externa/conexao/iniciar` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp-externa/conexao/progresso` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp-externa/conexao/concluir` | `disparos_whatsapp.editar` |
| POST | `/api/integracao-whatsapp-externa/conexao/desconectar` | `disparos_whatsapp.editar` |

## Código

- Disparos: `src/server/services/integracao-whatsapp/`
- Conexão externa (assistente): `src/server/services/integracao-whatsapp-externa/`, UI `src/components/integracao-whatsapp-externa/`
- Tabelas: `whatsapp_disparo_lote`, `whatsapp_disparo_item` (Prisma `WhatsappDisparoLote` / `WhatsappDisparoItem`)

## Erros conhecidos

| Código / situação | Comportamento |
|-------------------|---------------|
| Assistente desconectado | API retorna 409; UI exibe erro no envio |
| Secret inválido | 401 no assistente |
| Template não configurado | Bloqueio antes do envio na cobrança |
| `batch_limit_exceeded` | Lote truncado pelos limites diários do assistente |

**Não** registra palitagem nem atendimento automaticamente.