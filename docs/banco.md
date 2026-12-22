# Estrutura do banco

Modelo lógico do sistema de cobrança condominial. O desenho é genérico: os tipos abaixo valem para o motor que for escolhido. Campo JSON vira `JSONB` no PostgreSQL.

**Persistência:** **Prisma** é a fonte da verdade do schema (`prisma/schema.prisma`). `npx prisma migrate deploy` aplica `prisma/migrations/*.sql`. Tabelas normalizadas cobrem identidade (`role`/`user`), operacional, atendimentos, negociações, jurídico, distribuição, notificações e `app_setting`. A UI lê via `GET /api/catalog` e repositórios Prisma. Confirmação de importação grava só o escopo tocado via `saveImportConfirmationToPostgres` (`src/server/repositories/catalog-bulk-persist.ts`); **não** existe gravação de catálogo inteiro nem remoção de linhas “órfãs”. O AsyncLocalStorage na importação é escopo de request para validação (catálogo mínimo via `loadCadastrosParaPipelineImportacao`), não fonte da verdade. A tabela `catalogo_snapshot` foi removida (migration `20261110130000_drop_catalogo_snapshot`). Sem Docker e sem arquivo `.data` como fonte da verdade.

| Tabela | Papel |
| --- | --- |
| [role](#role) | Cargo e permissões |
| [user](#user) | Colaborador do sistema |
| [condominium](#condominium) | Condomínio |
| [unit](#unit) | Unidade do condomínio |
| [responsible_party](#responsible_party) | Pessoa ou empresa responsável |
| [unit_responsible_party](#unit_responsible_party) | Vínculo entre unidade e responsável |
| [debt](#debt) | Débito da unidade |
| [service_ticket](#service_ticket) | Atendimento da unidade |
| [negotiation_proposal](#negotiation_proposal) | Proposta de negociação / acordo (T15) |
| [negotiation_proposal_debt](#negotiation_proposal_debt) | Débitos vinculados à proposta + snapshot financeiro (T25) |
| [negotiation_proposal_debt_financial_change](#negotiation_proposal_debt_financial_change) | Histórico de alteração financeira do vínculo (T25) |
| [agreement_minuta_template](#agreement_minuta_template) | Referência ao Google Docs do termo de acordo |
| [agreement_installment](#agreement_installment) | Parcelas previstas do acordo confirmado (T16) |
| [agreement_payment](#agreement_payment) | Pagamentos vinculados a parcelas de acordo (T16) |
| [collection_assignment](#collection_assignment) | Responsável vigente na fila (unidade → atendente) |
| [legal_case_referral](#legal_case_referral) | Encaminhamento para análise jurídica (T17) |
| [legal_document](#legal_document) | Metadado de documento jurídico (T17) |
| [import](#import) | Importação de arquivo |
| [audit_log](#audit_log) | Auditoria de alteração |
| [internal_notification](#internal_notification) | Notificação in-app (T34) |
| [notification_failure](#notification_failure) | Falha ao emitir notificação (T34) |
| [user_push_token](#user_push_token) | Legado (push web removido); tabela mantida no schema |
| [app_setting](#app_setting) | Configurações de app (chave/valor JSON) |
| [whatsapp_disparo_lote](#whatsapp_disparo_lote) | Lote de disparo WhatsApp em revisão/envio |
| [whatsapp_disparo_item](#whatsapp_disparo_item) | Destino por unidade no lote |

## Diagrama

```mermaid
erDiagram
	role ||--o{ user : cargo
	condominium ||--o{ unit : possui
	unit ||--o{ unit_responsible_party : vincula
	responsible_party ||--o{ unit_responsible_party : vincula
	condominium ||--o{ debt : possui
	unit ||--o{ debt : possui
	unit ||--o{ service_ticket : refere
	unit ||--o{ negotiation_proposal : refere
	debt ||--o{ negotiation_proposal_debt : compoe
	negotiation_proposal ||--o{ negotiation_proposal_debt : inclui
	negotiation_proposal ||--o{ agreement_installment : parcelas
	agreement_installment ||--o{ agreement_payment : recebe
	negotiation_proposal ||--o{ agreement_payment : acordo
	unit ||--o{ agreement_installment : unidade
	unit ||--o{ agreement_payment : unidade
	unit ||--o{ legal_case_referral : refere
	user ||--o{ legal_case_referral : encaminha
	legal_case_referral ||--o{ legal_document : possui
	user ||--o{ negotiation_proposal : registra
	responsible_party ||--o{ service_ticket : refere
	user ||--o{ service_ticket : atende
	user ||--o{ import : executa
	user ||--o{ audit_log : registra
```

## role

Cargo do colaborador. As permissões ficam em JSON.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| nome | VARCHAR(255) | sim | | Nome do cargo |
| descricao | VARCHAR(255) | sim | | |
| permissao_json | TEXT | sim | | Permissões em JSON: por módulo e ação (`ler`, `criar`, `editar`, `excluir`, `exportar`; em **negociacoes** também `confirmar`, `recusar`, `cancelar` para decisão de proposta). Ver `src/lib/permissions/modulos.ts`. Cargos de fábrica com JSON vazio/`{}` são reparados na subida (`ensureIdentitySeed` / `unirPermissoesCargo`) e por migrations Prisma em `prisma/migrations/`. |
| ativo | BOOLEAN | não | padrão `true` | Cargo inativo não deve ser atribuído a novos colaboradores |

## user

Colaborador que opera o sistema.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| codigo | VARCHAR(32) | não | único | Código de login do colaborador |
| codigo_re | VARCHAR(16) | sim | único quando preenchido | RE do colaborador (`RE-10000` …); login e identificador operacional |
| cargo_id | INT | sim | FK → role.id | Cargo |
| nome | VARCHAR(255) | sim | | |
| telefone | VARCHAR(255) | sim | | |
| email | VARCHAR(255) | sim | | |
| senha | VARCHAR(255) | sim | | Senha |
| ativo | BOOLEAN | não | padrão `true` | Colaborador inativo não autentica; RE permanece reservado |
| avatar | TEXT | sim | | Data URL do avatar (JPEG/PNG/WebP); opcional. Migration `20261110140000_avatar_and_app_setting` |
| ultimo_acesso_em | TIMESTAMP | sim | | Última autenticação bem-sucedida (`POST /api/auth/login`) |

## condominium

Condomínio atendido.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| nome | VARCHAR(255) | sim | | |
| identificador_externo | VARCHAR(255) | sim | único quando preenchido | Código da administradora ou integração |
| status | VARCHAR | não | padrão `Ativo` | Ativo, Inativo |
| advogados_json | TEXT | sim | | Lista JSON dos advogados responsáveis |
| administradora | VARCHAR(255) | sim | | Nome da administradora do condomínio |
| estado | VARCHAR(255) | sim | | |
| cidade | VARCHAR(255) | sim | | |
| cep | VARCHAR(255) | sim | | |
| logradouro | VARCHAR(255) | sim | | |
| numero | TEXT | sim | | Número do endereço |
| complemento | VARCHAR(255) | sim | | |
| observacao | TEXT | sim | | |
| delinquency_tracking_days | INT | sim | ≥ 1 quando preenchido | Prazo em dias para acompanhamento da inadimplência no condomínio; `NULL` usa o padrão da aplicação (`LIMITE_AMIGAVEL_DIAS`, 60) |
| issued_amounts_json | TEXT | sim | JSON `{ "YYYY-MM": "150000.00" }` | Valor total emitido por mês (denominador do % de inadimplência por valor); informado no cadastro ou no painel `/debitos` |
| disparo_whatsapp_ativo | BOOLEAN | não | padrão `false` | Condomínio com disparo automático de cobrança por WhatsApp ativo (aba **Condomínio ativo** em `/disparos-whatsapp`). Migration `20261209010000_condominium_disparo_whatsapp_ativo` |

## unit

Unidade de um condomínio: apartamento, casa, sala ou loja.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| condominio_id | INT | não | FK → condominium.id | Condomínio da unidade |
| identificacao | VARCHAR | não | | Identificação. Ex.: 101, A-302 |
| bloco | VARCHAR | sim | | Bloco ou torre |
| tipo | VARCHAR | não | | Apartamento, Casa, Sala, Loja |
| status | VARCHAR | não | padrão `Ativa` | Ativa, Inativa |
| situacao | VARCHAR | não | padrão `Sem cobrança` | Sem cobrança (fora da fila), Em cobrança, Em acordo, Notificada, Ajuizada, Quitada |

## responsible_party

Pessoa física ou jurídica ligada às unidades.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| nome | VARCHAR | não | | Nome ou razão social |
| cpf_cnpj | VARCHAR | não | único | CPF ou CNPJ |
| tipo_pessoa | VARCHAR | não | | Fisica, Juridica |
| telefone | VARCHAR | sim | | Telefone principal |
| whatsapp | VARCHAR | sim | | |
| email | VARCHAR | sim | | |
| endereco | TEXT | sim | | Endereço completo em JSON |
| observacoes | TEXT | sim | | |

## unit_responsible_party

Vínculo de muitos para muitos entre unidade e responsável.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| unidade_id | INT | não | FK → unit.id | |
| responsavel_id | INT | não | FK → responsible_party.id | |
| tipo_vinculo | VARCHAR | não | | Proprietario, Inquilino, Administrador, Sindico |
| principal | BOOLEAN | sim | padrão `true` | Responsável principal do vínculo |
| observacoes | TEXT | sim | | |

## debt

Débito ou encargo de uma unidade.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| condominio_id | INT | não | FK → condominium.id | |
| unidade_id | INT | não | FK → unit.id | Unidade de origem |
| referencia | VARCHAR | não | | Referência da cobrança. Ex.: 09/2026 |
| descricao | VARCHAR | sim | | |
| data_vencimento | DATE | não | | |
| valor | DECIMAL(12,2) | sim | | Valor cobrado antes dos acréscimos |
| valor_original | DECIMAL(12,2) | sim | | |
| multa | DECIMAL(12,2) | sim | | |
| juros | DECIMAL(12,2) | sim | | |
| correcao | DECIMAL(12,2) | sim | | |
| honorarios | DECIMAL(12,2) | sim | | Honorários advocatícios (composição do relatório) |
| valor_atualizado | DECIMAL(12,2) | sim | | Total atualizado (inclui honorários quando vierem no arquivo) |
| status | VARCHAR | não | | Pendente, Pago, Vencido, Cancelado |
| data_pagamento | DATE | sim | | Data do pagamento, quando houver |
| valor_pago | DECIMAL(12,2) | sim | | Valor efetivamente pago |
| origem | VARCHAR | sim | | Superlógica, PDF ou outra administradora |
| identificador_externo | VARCHAR | sim | | ID ou código vindo da administradora |
| atualizado_em | TIMESTAMP | sim | | Última persistência (importação ou correção manual) |
| fonte_valores | VARCHAR | sim | | `origem` (valores da administradora) ou `manual` (correção no sistema; sem recálculo automático de encargos) |
| situacao_inadimplencia | VARCHAR | não | padrão `Ativa` | `Ativa` ou `Inadimplência prescrita` (classificação jurídica manual por débito) |
| usuario_prescricao_id | INT | sim | | Usuário que classificou como prescrita |
| prescrito_em | TIMESTAMP | sim | | Data/hora da classificação |
| justificativa_prescricao | TEXT | sim | | Motivo registrado na classificação |
| situacao_operacional | VARCHAR | não | padrão `Em aberto` | Situação operacional do débito (T24): `Em aberto`, `Em negociação`, `Quitada`, `Prescrita` — distinta da situação de cobrança da unidade |
| situacao_operacional_alterada_em | TIMESTAMP | sim | | Data/hora da última alteração da situação operacional |
| usuario_situacao_operacional_id | INT | sim | FK → user.id | Autor da última alteração da situação operacional |

## debt_settlement

Registro de quitação automática do débito após confirmação financeira (T28). Não remove o débito; complementa `debt_operational_situation_change`.

| Coluna | Tipo | Nulo | Descrição |
| --- | --- | --- | --- |
| id | INT | não | PK |
| debt_id | INT | não | FK → debt.id |
| unit_id | INT | não | FK → unit.id |
| settled_at | TIMESTAMPTZ | não | Data/hora da quitação |
| paid_amount | DECIMAL(12,2) | não | Valor efetivamente quitado |
| proposal_id | VARCHAR(64) | sim | FK → negotiation_proposal.id, quando negociação formalizada |
| confirmed_by_user_id | INT | sim | FK → user.id — quem confirmou o pagamento ou alteração |
| unit_situation_before | VARCHAR(64) | sim | Situação de cobrança da unidade antes da reavaliação |
| unit_situation_after | VARCHAR(64) | sim | Reservado para extensão; transição efetiva também em audit_log |
| source | VARCHAR(32) | não | Origem (`pagamento_confirmado`, `importacao`, `debito_gravado`, etc.) |
| notes | TEXT | sim | Observação contextual |

## debt_operational_situation_change

Histórico de alterações da situação operacional de cada débito (T24).

| Coluna | Tipo | Nulo | Descrição |
| --- | --- | --- | --- |
| id | INT | não | PK |
| debito_id | INT | não | FK → debt.id |
| situacao_anterior | VARCHAR | sim | Valor anterior |
| situacao_nova | VARCHAR | não | Novo valor |
| usuario_id | INT | sim | FK → user.id |
| alterado_em | TIMESTAMP | não | Data/hora |
| observacoes | TEXT | sim | Contexto da alteração |

## unit_delinquency_period

Períodos em que a unidade permaneceu inadimplente (débito vencido em situação operacional ativa), sem sobrescrever intervalos anteriores (T24).

| Coluna | Tipo | Nulo | Descrição |
| --- | --- | --- | --- |
| id | INT | não | PK |
| unidade_id | INT | não | FK → unit.id |
| inicio_em | DATE | não | Início do período (vencimento do primeiro débito ativo ou data de abertura) |
| fim_em | DATE | sim | Fim do período quando a unidade volta a ficar em dia |
| usuario_abertura_id | INT | sim | FK → user.id |
| usuario_encerramento_id | INT | sim | FK → user.id |

## collection_assignment

Histórico de responsáveis pela cobrança na fila operacional. Vigência: `encerrado_em` nulo. Protótipo: `AtribuicaoCobranca` em `catalogo.ts`; gestão manual via T09 (`src/lib/distribuicao/service.ts`, `/api/distribuicao/*`).

| Coluna | Tipo | Nulo | Descrição |
| --- | --- | --- | --- |
| id | INT | não | PK |
| unidade_id | INT | não | FK → unit.id |
| atendente_id | INT | não | FK → user.id |
| atribuido_por_id | INT | não | FK → user.id |
| atribuido_em | TIMESTAMP | não | Início da vigência |
| encerrado_em | TIMESTAMP | sim | Fim (redistribuição) |
| motivo | TEXT | sim | |
| anterior_atendente_id | INT | sim | FK → user.id |

## service_ticket

Atendimento (palitagem) de uma unidade. Quem registra é o colaborador logado.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | UUID | não | PK | |
| unidade_id | INT | não | FK → unit.id | |
| responsavel_id | INT | sim | FK → responsible_party.id | |
| usuario_id | INT | não | FK → user.id | Atendente |
| data_hora | TIMESTAMP | não | | |
| canal | VARCHAR | sim | | WhatsApp, Telefone, E-mail, SMS, Presencial, Carta/notificação |
| respondeu | VARCHAR | sim | | Sim / Não — houve resposta do condômino ou administradora |
| motivo | VARCHAR | sim | | Motivo da pendência (catálogo em `motivosPendencia`) quando respondeu = Sim |
| assunto | VARCHAR | sim | | |
| descricao | TEXT | sim | | Observações |
| status | VARCHAR | não | | Resolvido, Pendente |
| data_proxima_acao | DATE | sim | | Data prevista para a próxima ação |
| proxima_acao | VARCHAR | sim | | Próxima ação a executar |
| retorno_concluido_em | TIMESTAMP | sim | | Data/hora em que o retorno agendado foi marcado como realizado |
| retorno_concluido_por_id | INT | sim | FK → user.id | Quem marcou o retorno como realizado |

## legal_case_referral

Encaminhamento de cobrança para análise jurídica (T17). Não dispara ajuizamento. Protótipo: `EncaminhamentoJuridico` em `catalogo.ts`; API `/api/juridico/encaminhamentos`.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | UUID | não | PK | |
| condominio_id | INT | não | FK → condominium.id | |
| unidade_id | INT | não | FK → unit.id | |
| usuario_id | INT | não | FK → user.id | Autor do encaminhamento |
| encaminhado_em | TIMESTAMP | não | | |
| status | VARCHAR | não | | Estados provisórios (catálogo em `statusEncaminhamentoJuridico`) |
| advogado_responsavel | VARCHAR | não | | Nome do advogado vinculado ao condomínio |
| observacoes | TEXT | sim | | |
| debito_ids_json | TEXT | sim | | Lista JSON de IDs de débitos |
| resumo_contexto | TEXT | sim | | Snapshot textual do caso |
| atualizado_em | TIMESTAMP | não | | |
| atualizado_por_id | INT | não | FK → user.id | |

## legal_document

Metadado de documento ligado ao encaminhamento (referência interna; sem envio a tribunais). Protótipo: `DocumentoJuridico` em `catalogo.ts`.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | UUID | não | PK | |
| encaminhamento_id | UUID | não | FK → legal_case_referral.id | |
| titulo | VARCHAR | não | | |
| descricao | TEXT | sim | | |
| referencia_arquivo | VARCHAR | sim | | Pasta, caminho ou identificador interno |
| registrado_em | TIMESTAMP | não | | |
| registrado_por_id | INT | não | FK → user.id | |

## negotiation_proposal

Proposta de negociação (T15). Não representa pagamento recebido. Protótipo: `PropostaNegociacao` em `catalogo.ts`; API `/api/propostas`.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | UUID | não | PK | |
| condominio_id | INT | não | FK → condominium.id | |
| unidade_id | INT | não | FK → unit.id | |
| usuario_id | INT | não | FK → user.id | Autor da proposta |
| criado_em | TIMESTAMP | não | | Data/hora do registro |
| status | VARCHAR | não | | Em análise, Aceita, Recusada, Cancelada |
| valor_proposto | DECIMAL(12,2) | não | | Valor total proposto (sem recálculo automático de encargos) |
| observacoes | TEXT | sim | | |
| acordo_confirmado_em | TIMESTAMP | sim | | Preenchido quando status = Aceita |
| acordo_confirmado_por_id | INT | sim | FK → user.id | Quem confirmou o acordo |
| termos_aprovados | TEXT | sim | | Termos textuais do acordo confirmado |
| advogado_responsavel_id | INT | sim | FK → user.id | Advogado do condomínio no registro |
| valor_divida_original | DECIMAL(12,2) | sim | | Snapshot soma valor original dos débitos |
| valor_divida_atualizada | DECIMAL(12,2) | sim | | Snapshot soma valor atualizado |
| quantidade_parcelas | INT | sim | | Parcelas acordadas na proposta |
| valores_definidos_por_id | INT | sim | FK → user.id | Quem definiu valores |
| valores_aprovados_por_id | INT | sim | FK → user.id | Quem aprovou o acordo |
| negotiation_queue_at | TIMESTAMPTZ | sim | | Entrada na fila de negociação (T26 opção A) |
| negotiation_queue_by_user_id | INT | sim | FK → user.id | Atendente que encaminhou |
| legal_assumption_at | TIMESTAMPTZ | sim | | Data/hora da assunção jurídica pelo advogado |
| legal_assumption_by_user_id | INT | sim | FK → user.id | Advogado que assumiu |
| legal_assumption_referral_id | VARCHAR(64) | sim | FK → legal_case_referral.id | Encaminhamento gerado na assunção |
| documents_sent_at | TIMESTAMPTZ | sim | | Etapa 2 — termo e boleto de honorários enviados |
| documents_sent_by_id | INT | sim | FK → user.id | Quem confirmou o envio |
| confirmation_at | TIMESTAMPTZ | sim | | Etapa 3 — termo assinado e honorários pagos |
| confirmation_by_id | INT | sim | FK → user.id | Quem confirmou |
| condo_boletos_sent_at | TIMESTAMPTZ | sim | | Etapa 4 — boletos do condomínio enviados |
| condo_boletos_sent_by_id | INT | sim | FK → user.id | Quem confirmou |
| forwarded_at | TIMESTAMPTZ | sim | | Etapa 5 — termo e identidade enviados ao grupo de homologações |
| forwarded_by_id | INT | sim | FK → user.id | Quem confirmou o encaminhamento |
| homologated_at | TIMESTAMPTZ | sim | | Etapa 6 — homologação confirmada |
| homologated_by_id | INT | sim | FK → user.id | Quem confirmou a homologação |
| minuta_clicksign_envelope_id | VARCHAR(64) | sim | | ID do envelope Clicksign (um PDF por proposta) |
| minuta_clicksign_documento_id | VARCHAR(64) | sim | | ID do documento no envelope |
| minuta_clicksign_signer_devedor_id | VARCHAR(64) | sim | | Signatário condômino |
| minuta_clicksign_signer_escritorio_id | VARCHAR(64) | sim | | Signatário escritório |
| minuta_clicksign_link_devedor | TEXT | sim | | URL de assinatura do condômino |
| minuta_clicksign_link_escritorio | TEXT | sim | | URL de assinatura do escritório |
| minuta_clicksign_enviado_em | TIMESTAMP | sim | | Momento do envio à Clicksign |

## negotiation_next_step_decision

Decisão explícita do atendente após registrar proposta (T26). Uma linha por proposta (`proposal_id` único).

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | VARCHAR(64) | não | PK | |
| proposal_id | VARCHAR(64) | não | FK → negotiation_proposal.id, UNIQUE | Proposta vinculada |
| condominio_id | INT | não | FK → condominium.id | |
| unidade_id | INT | não | FK → unit.id | |
| usuario_id | INT | não | FK → user.id | Atendente que decidiu (RE no histórico) |
| decided_at | TIMESTAMPTZ | não | | Data/hora da confirmação |
| action | VARCHAR(64) | não | | `forward_negotiation_queue`, `continue_service`, `forward_analysis` |
| analysis_target | VARCHAR(32) | sim | | `lawyer_negotiation` ou `juridico` (só opção C) |
| destination_label | VARCHAR(255) | não | | Destino exibido no resumo |
| responsible_user_id | INT | sim | FK → user.id | Responsável pelo recebimento quando aplicável |
| legal_referral_id | VARCHAR(64) | sim | FK → legal_case_referral.id | Encaminhamento jurídico criado na opção C |
| notes | TEXT | sim | | Observações do atendente |
| idempotency_key | VARCHAR(128) | não | UNIQUE | Anti clique duplo |

## lawyer_negotiation_rule

Limites de negociação por advogado (`usuario_id` = PK). Padrões: 30% desconto, 24 parcelas.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| usuario_id | INT | não | PK, FK → user.id | Advogado |
| desconto_maximo_percent | DECIMAL(5,2) | não | | Teto de desconto sobre dívida atualizada |
| parcelas_maximas | INT | não | | Máximo de parcelas na proposta |
| atualizado_em | TIMESTAMPTZ | não | | |
| atualizado_por_id | INT | sim | FK → user.id | Administradora |

## agreement_minuta_template

Referência ao Google Docs do termo de acordo. Ver [minutas.md](modulos/minutas.md).

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | VARCHAR(64) | não | PK | UUID |
| titulo | VARCHAR | não | | Nome do modelo |
| tipo | VARCHAR | não | | Ex.: `termo_acordo_extrajudicial` |
| google_document_id | VARCHAR(128) | sim | | ID do documento no Google Docs |
| padrao | BOOLEAN | não | único parcial `WHERE padrao` | Minuta padrão da carteira |
| condominios_json | TEXT | sim | | Array JSON de IDs; vazio se padrão |
| criado_em | TIMESTAMP | não | | |
| atualizado_em | TIMESTAMP | não | | |
| criado_por_id | INT | sim | FK → user.id | |

## agreement_installment

Parcelas do cronograma após acordo confirmado (proposta **Aceita**). Valor **previsto** — não representa recebimento. Protótipo: `ParcelaAcordo` em `catalogo.ts`; API `POST/GET /api/propostas/:id/parcelas`.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | UUID | não | PK | |
| proposta_id | UUID | não | FK → negotiation_proposal.id | Acordo de origem |
| condominio_id | INT | não | FK → condominium.id | |
| unidade_id | INT | não | FK → unit.id | |
| numero | INT | não | único por proposta | Número da parcela |
| valor_previsto | DECIMAL(12,2) | não | | Valor previsto da parcela |
| vencimento_em | DATE | não | | Data de vencimento |
| criado_em | TIMESTAMP | não | | |
| criado_por_id | INT | não | FK → user.id | |
| cancelado_em | TIMESTAMPTZ | sim | | Cancelamento auditado |

Status operacional (**Pendente**, **Paga**, **Vencida**, **Cancelada**) é calculado em `src/lib/acordos/resumo.ts` a partir de vencimento, cancelamento e pagamentos **Confirmados**.

## agreement_payment

Pagamento informado ou confirmado contra uma parcela. Não altera automaticamente `debt.status`. Protótipo: `PagamentoAcordo` em `catalogo.ts`; API `POST/GET /api/propostas/:id/pagamentos`, correção `PATCH /api/pagamentos-acordo/:id`.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | UUID | não | PK | |
| proposta_id | UUID | não | FK → negotiation_proposal.id | |
| parcela_id | UUID | não | FK → agreement_installment.id | |
| unidade_id | INT | não | FK → unit.id | |
| valor | DECIMAL(12,2) | não | | |
| data_pagamento | TIMESTAMP | não | | Data informada do pagamento |
| referencia_comprovante | VARCHAR | sim | | Referência ou comprovante |
| confirmacao | VARCHAR | não | | Informado ou Confirmado |
| criado_em | TIMESTAMP | não | | |
| registrado_por_id | INT | não | FK → user.id | |

## negotiation_proposal_debt

Associação N:N entre proposta e débitos cobertos pela tratativa.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| proposta_id | UUID | não | FK → negotiation_proposal.id | |
| debito_id | INT | não | FK → debt.id | Débito da mesma unidade |
| valor_original_registrado | DECIMAL(12,2) | sim | | Snapshot na formalização (T25) |
| valor_negociado_alocado | DECIMAL(12,2) | sim | | Parcela do valor proposto no débito |
| desconto_concedido | DECIMAL(12,2) | sim | | Diferença registrada no acordo |
| valor_pago_confirmado | DECIMAL(12,2) | não | padrão 0 | Soma alocada dos pagamentos confirmados |
| saldo_restante | DECIMAL(12,2) | sim | | Negociado − pago confirmado (por débito) |
| formalizado_em | TIMESTAMP | sim | | Preenchido ao confirmar acordo |
| formalizado_por_id | INT | sim | FK → user.id | |

## negotiation_proposal_debt_financial_change

Auditoria de correções do snapshot financeiro por vínculo débito–proposta (T25).

| Coluna | Tipo | Nulo | Descrição |
| --- | --- | --- | --- |
| id | INT | não | PK |
| vinculo_id | INT | não | FK → negotiation_proposal_debt.id |
| debito_id | INT | não | FK → debt.id |
| proposta_id | UUID | não | FK → negotiation_proposal.id |
| campo | VARCHAR | não | Ex.: `saldo_restante`, `valor_pago_confirmado` |
| valor_anterior | TEXT | sim | |
| valor_novo | TEXT | sim | |
| usuario_id | INT | sim | FK → user.id |
| alterado_em | TIMESTAMP | não | |
| observacoes | TEXT | sim | |

## import

Histórico de importação de arquivos: débitos, unidades, responsáveis e outros.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| origem | VARCHAR | sim | | Administradora ou formato. Ex.: Superlógica, PDF |
| tipo | VARCHAR | não | | debitos, responsaveis, unidades |
| arquivo | VARCHAR | sim | | Nome ou caminho do arquivo |
| status | VARCHAR | não | | Processando, Concluida, Erro, Cancelada |
| quantidade_registros | INT | sim | | |
| quantidade_importados | INT | sim | | |
| quantidade_atualizados | INT | sim | | |
| quantidade_erros | INT | sim | | |
| observacao_interna | TEXT | sim | | JSON opcional: `hashArquivo`, `formato` (ex. `planilha-inadimplencia-v1` / `relatorio-inadimplencia-gestao-v1`), `dataBase` (`AAAA-MM-DD`, data a que se referem os valores do arquivo), `relatorio` com erros/ignorados |
| usuario_id | INT | não | FK → user.id | Quem executou a importação |
| data_importacao | TIMESTAMP | não | | |

## audit_log

Registro de cada alteração feita no sistema.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| usuario_id | INT | sim | FK → user.id | Colaborador que realizou a ação |
| entidade | VARCHAR | não | | Tabela afetada. Ex.: debt, unit |
| registro_id | VARCHAR | sim | | ID do registro afetado |
| acao | VARCHAR | não | | INSERT, UPDATE, DELETE |
| dados_anteriores | TEXT | sim | | Estado antes da alteração, em JSON |
| dados_novos | TEXT | sim | | Estado depois da alteração, em JSON |
| campos_alterados | TEXT | sim | | Campos modificados |
| ip | VARCHAR | sim | | |
| user_agent | VARCHAR | sim | | |
| data_hora | TIMESTAMP | não | | |

## internal_notification

Alertas in-app por colaborador (T34). Protótipo em `NotificacaoInterna` (`catalogo.ts`).

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| chave_idempotencia | VARCHAR | não | único | Evita duplicidade por evento |
| evento | VARCHAR | não | | retorno_agendado, retorno_lembrete_hoje, cobranca_atribuida, inadimplencia_prazo_* (T03), acordo_etapa_pendente, acordo_etapa_lembrete |
| destinatario_id | INT | não | FK → user.id | Caixa pessoal |
| titulo | VARCHAR | não | | |
| descricao | TEXT | sim | | |
| entidade_tipo | VARCHAR | não | | service_ticket, collection_assignment, debt, negotiation_proposal |
| registro_id | VARCHAR | não | | ID do registro relacionado |
| unidade_id | INT | sim | FK → unit.id | Para escopo e deep link |
| condominio_id | INT | sim | FK → condominium.id | |
| criado_em | TIMESTAMP | não | | |
| lida_em | TIMESTAMP | sim | | |

## notification_failure

Falhas ao emitir notificação (não bloqueia fluxo principal).

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| chave_idempotencia | VARCHAR | sim | | |
| evento | VARCHAR | sim | | |
| destinatario_id | INT | sim | | |
| erro | TEXT | não | | |
| ocorrido_em | TIMESTAMP | não | | |

## user_push_token

Tabela legada; não há mais código que registre ou consulte tokens. Migration `20261113130000_user_push_token`.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| id | INT | não | PK, autoincremento | |
| usuario_id | INT | não | FK → user.id, ON DELETE CASCADE | Dono do dispositivo |
| fcm_token | VARCHAR(512) | não | único | Token Firebase Cloud Messaging |
| user_agent | VARCHAR(512) | sim | | Navegador/dispositivo no registro |
| criado_em | TIMESTAMP | não | | Primeiro registro |
| ultimo_uso_em | TIMESTAMP | não | | Última renovação do token |

## app_setting

Configurações persistidas do aplicativo (ex.: distribuição automática). Migration `20261110140000_avatar_and_app_setting`.

| Coluna | Tipo | Nulo | Restrição | Descrição |
| --- | --- | --- | --- | --- |
| chave | VARCHAR(128) | não | PK | Identificador da configuração |
| valor | JSONB | não | | Payload da configuração |
| atualizado_em | TIMESTAMPTZ | não | padrão `NOW()` | Última atualização |

Chave `disparo_whatsapp` (JSON canônico em camelCase): mensagens, template Meta, `languageCode`, `variaveisOrdem`, `mensagensPorProcesso`, campos legado `mensagem`/`templateName`/`processoMensagemAtivo`. A lista de condomínios ativos no disparo é a fonte **`condominium.disparo_whatsapp_ativo`** (espelhada em `condominiosAtivos` ao carregar a config). — ver [integracao-whatsapp.md](modulos/integracao-whatsapp.md).

Chave `conexao_whatsapp_padrao` (JSON): metadados da conta oficial de fábrica (`verifiedName`, `displayPhone`, `telefoneE164`) — gravada por `prisma/seed.ts`; tokens Meta ficam no **whatsapp-assistant**.

## whatsapp_disparo_lote

Migration `20261207230000_whatsapp_disparo`.

| Coluna | Tipo | Descrição |
| --- | --- | --- |
| id | INT | PK |
| status | VARCHAR(32) | `em_revisao`, `enviando`, `concluido`, `cancelado` |
| gerado_em | TIMESTAMPTZ | Criação do lote |
| aprovado_por_usuario_id | INT | FK user (quem aprovou envio) |
| aprovado_em | TIMESTAMPTZ | Momento da aprovação |

## whatsapp_disparo_envio_registro

Migration `20261219220000_whatsapp_disparo_envio_registro`. Snapshot de cada tentativa/enfileiramento de disparo (aba **Histórico de envio**).

| Coluna | Tipo | Descrição |
| --- | --- | --- |
| id | INT | PK |
| chave_idempotencia | VARCHAR(255) | Idempotência do destino |
| item_id | INT | FK opcional ao item da fila |
| lote_id | INT | FK lote |
| unidade_id, debito_id | INT | Origem |
| telefone | VARCHAR(32) | Destino no momento do registro |
| situacao | VARCHAR(32) | `enfileirado`, `aguardando_pacote`, `enviado`, `falha` |
| erro | TEXT | Detalhe quando falha |
| registrado_em | TIMESTAMPTZ | Momento do registro |
| nome_titular, nome_condominio, rotulo_unidade, dias_atraso, referencia_debito | | Snapshot para a UI |

## whatsapp_disparo_item

| Coluna | Tipo | Descrição |
| --- | --- | --- |
| id | INT | PK |
| lote_id | INT | FK lote |
| unidade_id, debito_id | INT | Origem operacional |
| telefone | VARCHAR(32) | Destino (editável na UI) |
| incluido | BOOLEAN | Checkbox na fila |
| status | VARCHAR(32) | `pendente_revisao`, `enviado`, `falha`, `excluido` |
| chave_idempotencia | VARCHAR(255) | único — evita reenvio |
| erro, enviado_em, payload_resposta | | Resultado do assistente |
| nome_titular, nome_condominio, rotulo_unidade, dias_atraso, referencia_debito | | Snapshot para a tela |
| variaveis_template | JSONB | Parâmetros do template Meta |

## Relacionamentos

| De | Para | Cardinalidade | Coluna |
| --- | --- | --- | --- |
| user | role | muitos para um | cargo_id |
| unit | condominium | muitos para um | condominio_id |
| unit_responsible_party | unit | muitos para um | unidade_id |
| unit_responsible_party | responsible_party | muitos para um | responsavel_id |
| debt | condominium | muitos para um | condominio_id |
| debt | unit | muitos para um | unidade_id |
| service_ticket | unit | muitos para um | unidade_id |
| negotiation_proposal | unit | muitos para um | unidade_id |
| negotiation_proposal | user | muitos para um | usuario_id |
| negotiation_proposal_debt | negotiation_proposal | muitos para um | proposta_id |
| negotiation_proposal_debt | debt | muitos para um | debito_id |
| agreement_installment | negotiation_proposal | muitos para um | proposta_id |
| agreement_installment | unit | muitos para um | unidade_id |
| agreement_payment | agreement_installment | muitos para um | parcela_id |
| agreement_payment | negotiation_proposal | muitos para um | proposta_id |
| agreement_payment | unit | muitos para um | unidade_id |
| legal_case_referral | unit | muitos para um | unidade_id |
| legal_case_referral | condominium | muitos para um | condominio_id |
| legal_case_referral | user | muitos para um | usuario_id |
| legal_document | legal_case_referral | muitos para um | encaminhamento_id |
| service_ticket | responsible_party | muitos para um | responsavel_id |
| service_ticket | user | muitos para um | usuario_id |
| import | user | muitos para um | usuario_id |
| audit_log | user | muitos para um | usuario_id |
| internal_notification | user | muitos para um | destinatario_id |
| internal_notification | unit | muitos para um | unidade_id |
| user_push_token | user | muitos para um | usuario_id |
