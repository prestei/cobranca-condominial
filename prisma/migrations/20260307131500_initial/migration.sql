-- Migration inicial única: schema completo alinhado a prisma/schema.prisma.
-- Consolidação das migrations incrementais (sem ADD COLUMN / DROP / UPDATE / repair).
-- FKs definidas como CONSTRAINT no CREATE TABLE.

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "app_setting" (
    "chave" VARCHAR(128) NOT NULL,
    "valor" JSONB NOT NULL,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_setting_pkey" PRIMARY KEY ("chave")
);

-- CreateTable
CREATE TABLE "condominium" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(255),
    "identificador_externo" VARCHAR(255),
    "status" VARCHAR(32) NOT NULL DEFAULT 'Ativo',
    "advogados_json" TEXT,
    "administradora" VARCHAR(255),
    "estado" VARCHAR(255),
    "cidade" VARCHAR(255),
    "cep" VARCHAR(255),
    "logradouro" VARCHAR(255),
    "numero" TEXT,
    "complemento" VARCHAR(255),
    "observacao" TEXT,
    "delinquency_tracking_days" INTEGER,
    "issued_amounts_json" TEXT,

    CONSTRAINT "condominium_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "responsible_party" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(255) NOT NULL,
    "cpf_cnpj" VARCHAR(64) NOT NULL,
    "tipo_pessoa" VARCHAR(32) NOT NULL,
    "telefone" VARCHAR(64),
    "whatsapp" VARCHAR(64),
    "email" VARCHAR(255),
    "endereco" TEXT,
    "observacoes" TEXT,

    CONSTRAINT "responsible_party_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(255),
    "descricao" VARCHAR(255),
    "permissao_json" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unit" (
    "id" SERIAL NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "identificacao" VARCHAR(64) NOT NULL,
    "bloco" VARCHAR(64),
    "tipo" VARCHAR(64) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'Ativa',
    "situacao" VARCHAR(64) NOT NULL DEFAULT 'Sem cobrança',

    CONSTRAINT "unit_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "unit_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominium"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "user" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(32) NOT NULL,
    "cargo_id" INTEGER,
    "nome" VARCHAR(255),
    "cpf" VARCHAR(255),
    "data_nascimento" VARCHAR(255),
    "telefone" VARCHAR(255),
    "email" VARCHAR(255),
    "senha" VARCHAR(255),
    "codigo_re" VARCHAR(16),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "avatar" TEXT,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_cargo_id_fkey" FOREIGN KEY ("cargo_id") REFERENCES "role"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "unit_responsible_party" (
    "id" SERIAL NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "responsavel_id" INTEGER NOT NULL,
    "tipo_vinculo" VARCHAR(64) NOT NULL,
    "principal" BOOLEAN DEFAULT true,
    "observacoes" TEXT,

    CONSTRAINT "unit_responsible_party_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "unit_responsible_party_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "unit_responsible_party_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "responsible_party"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER,
    "entidade" VARCHAR(64) NOT NULL,
    "registro_id" VARCHAR(64),
    "acao" VARCHAR(32) NOT NULL,
    "dados_anteriores" TEXT,
    "dados_novos" TEXT,
    "campos_alterados" TEXT,
    "ip" VARCHAR(64),
    "user_agent" TEXT,
    "data_hora" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_log_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "collection_assignment" (
    "id" SERIAL NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "atendente_id" INTEGER NOT NULL,
    "atribuido_por_id" INTEGER NOT NULL,
    "atribuido_em" TIMESTAMP(3) NOT NULL,
    "encerrado_em" TIMESTAMP(3),
    "motivo" TEXT,
    "anterior_atendente_id" INTEGER,

    CONSTRAINT "collection_assignment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "collection_assignment_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "collection_assignment_atendente_id_fkey" FOREIGN KEY ("atendente_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "collection_assignment_atribuido_por_id_fkey" FOREIGN KEY ("atribuido_por_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "collection_assignment_anterior_atendente_id_fkey" FOREIGN KEY ("anterior_atendente_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "debt" (
    "id" SERIAL NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "referencia" VARCHAR(64) NOT NULL,
    "descricao" VARCHAR(255),
    "data_vencimento" DATE NOT NULL,
    "valor" DECIMAL(12,2),
    "valor_original" DECIMAL(12,2),
    "multa" DECIMAL(12,2),
    "juros" DECIMAL(12,2),
    "correcao" DECIMAL(12,2),
    "valor_atualizado" DECIMAL(12,2),
    "status" VARCHAR(32) NOT NULL,
    "data_pagamento" DATE,
    "valor_pago" DECIMAL(12,2),
    "origem" VARCHAR(64),
    "identificador_externo" VARCHAR(255),
    "atualizado_em" TIMESTAMP(3),
    "fonte_valores" VARCHAR(32),
    "situacao_inadimplencia" VARCHAR(64) NOT NULL DEFAULT 'Ativa',
    "usuario_prescricao_id" INTEGER,
    "prescrito_em" TIMESTAMP(3),
    "justificativa_prescricao" TEXT,
    "situacao_operacional" VARCHAR(32) NOT NULL DEFAULT 'Em aberto',
    "situacao_operacional_alterada_em" TIMESTAMP(3),
    "usuario_situacao_operacional_id" INTEGER,

    CONSTRAINT "debt_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "debt_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominium"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "debt_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "debt_usuario_situacao_operacional_id_fkey" FOREIGN KEY ("usuario_situacao_operacional_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "import" (
    "id" SERIAL NOT NULL,
    "processo_id" VARCHAR(64),
    "origem" VARCHAR(64),
    "tipo" VARCHAR(64) NOT NULL,
    "arquivo" VARCHAR(512),
    "status" VARCHAR(64) NOT NULL,
    "quantidade_registros" INTEGER,
    "quantidade_importados" INTEGER,
    "quantidade_atualizados" INTEGER,
    "quantidade_ignorados" INTEGER,
    "quantidade_erros" INTEGER,
    "observacao_interna" TEXT,
    "usuario_id" INTEGER NOT NULL,
    "iniciado_em" TIMESTAMP(3),
    "usuario_aprovacao_id" INTEGER,
    "aprovado_em" TIMESTAMP(3),
    "data_importacao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "import_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "import_usuario_aprovacao_id_fkey" FOREIGN KEY ("usuario_aprovacao_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "internal_notification" (
    "id" SERIAL NOT NULL,
    "chave_idempotencia" VARCHAR(255) NOT NULL,
    "evento" VARCHAR(64) NOT NULL,
    "destinatario_id" INTEGER NOT NULL,
    "titulo" VARCHAR(255) NOT NULL,
    "descricao" TEXT,
    "entidade_tipo" VARCHAR(64) NOT NULL,
    "registro_id" VARCHAR(64) NOT NULL,
    "unidade_id" INTEGER,
    "condominio_id" INTEGER,
    "criado_em" TIMESTAMP(3) NOT NULL,
    "lida_em" TIMESTAMP(3),

    CONSTRAINT "internal_notification_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "internal_notification_destinatario_id_fkey" FOREIGN KEY ("destinatario_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "lawyer_negotiation_rule" (
    "usuario_id" INTEGER NOT NULL,
    "desconto_maximo_percent" DECIMAL(5,2) NOT NULL DEFAULT 30,
    "parcelas_maximas" INTEGER NOT NULL DEFAULT 24,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    "atualizado_por_id" INTEGER,

    CONSTRAINT "lawyer_negotiation_rule_pkey" PRIMARY KEY ("usuario_id"),
    CONSTRAINT "lawyer_negotiation_rule_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "lawyer_negotiation_rule_atualizado_por_id_fkey" FOREIGN KEY ("atualizado_por_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "legal_case_referral" (
    "id" VARCHAR(64) NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "encaminhado_em" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(64) NOT NULL,
    "advogado_responsavel" VARCHAR(255) NOT NULL,
    "observacoes" TEXT,
    "debito_ids_json" TEXT,
    "resumo_contexto" TEXT,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    "atualizado_por_id" INTEGER NOT NULL,

    CONSTRAINT "legal_case_referral_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "legal_case_referral_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominium"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "legal_case_referral_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "legal_case_referral_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "legal_case_referral_atualizado_por_id_fkey" FOREIGN KEY ("atualizado_por_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "notification_failure" (
    "id" SERIAL NOT NULL,
    "chave_idempotencia" VARCHAR(255) NOT NULL,
    "evento" VARCHAR(64) NOT NULL,
    "destinatario_id" INTEGER NOT NULL,
    "erro" TEXT NOT NULL,
    "ocorrido_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_failure_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notification_failure_destinatario_id_fkey" FOREIGN KEY ("destinatario_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "service_ticket" (
    "id" VARCHAR(64) NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "responsavel_id" INTEGER,
    "usuario_id" INTEGER NOT NULL,
    "data_hora" TIMESTAMP(3) NOT NULL,
    "canal" VARCHAR(64),
    "respondeu" VARCHAR(16),
    "motivo" VARCHAR(255),
    "assunto" VARCHAR(255),
    "descricao" TEXT,
    "status" VARCHAR(32) NOT NULL,
    "data_proxima_acao" TIMESTAMP(3),
    "proxima_acao" VARCHAR(255),
    "retorno_concluido_em" TIMESTAMP(3),
    "retorno_concluido_por_id" INTEGER,

    CONSTRAINT "service_ticket_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "service_ticket_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "service_ticket_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "responsible_party"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "service_ticket_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "service_ticket_retorno_concluido_por_id_fkey" FOREIGN KEY ("retorno_concluido_por_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "unit_delinquency_period" (
    "id" SERIAL NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "inicio_em" DATE NOT NULL,
    "fim_em" DATE,
    "usuario_abertura_id" INTEGER,
    "usuario_encerramento_id" INTEGER,

    CONSTRAINT "unit_delinquency_period_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "unit_delinquency_period_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "unit_delinquency_period_usuario_abertura_id_fkey" FOREIGN KEY ("usuario_abertura_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "unit_delinquency_period_usuario_encerramento_id_fkey" FOREIGN KEY ("usuario_encerramento_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "user_push_token" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "fcm_token" VARCHAR(512) NOT NULL,
    "user_agent" VARCHAR(512),
    "criado_em" TIMESTAMP(3) NOT NULL,
    "ultimo_uso_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_push_token_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_push_token_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "debt_operational_situation_change" (
    "id" SERIAL NOT NULL,
    "debito_id" INTEGER NOT NULL,
    "situacao_anterior" VARCHAR(32),
    "situacao_nova" VARCHAR(32) NOT NULL,
    "usuario_id" INTEGER,
    "alterado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observacoes" TEXT,

    CONSTRAINT "debt_operational_situation_change_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "debt_operational_situation_change_debito_id_fkey" FOREIGN KEY ("debito_id") REFERENCES "debt"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "debt_operational_situation_change_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "legal_document" (
    "id" VARCHAR(64) NOT NULL,
    "encaminhamento_id" VARCHAR(64) NOT NULL,
    "titulo" VARCHAR(255) NOT NULL,
    "descricao" TEXT,
    "referencia_arquivo" VARCHAR(512),
    "registrado_em" TIMESTAMP(3) NOT NULL,
    "registrado_por_id" INTEGER NOT NULL,

    CONSTRAINT "legal_document_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "legal_document_encaminhamento_id_fkey" FOREIGN KEY ("encaminhamento_id") REFERENCES "legal_case_referral"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "legal_document_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "negotiation_proposal" (
    "id" VARCHAR(64) NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(32) NOT NULL,
    "valor_proposto" DECIMAL(12,2) NOT NULL,
    "observacoes" TEXT,
    "debito_ids_json" TEXT,
    "acordo_confirmado_em" TIMESTAMP(3),
    "acordo_confirmado_por_id" INTEGER,
    "termos_aprovados" TEXT,
    "advogado_responsavel_id" INTEGER,
    "valor_divida_original" DECIMAL(12,2),
    "valor_divida_atualizada" DECIMAL(12,2),
    "quantidade_parcelas" INTEGER,
    "valores_definidos_por_id" INTEGER,
    "valores_aprovados_por_id" INTEGER,
    "negotiation_queue_at" TIMESTAMP(3),
    "negotiation_queue_by_user_id" INTEGER,
    "legal_assumption_at" TIMESTAMP(3),
    "legal_assumption_by_user_id" INTEGER,
    "legal_assumption_referral_id" VARCHAR(64),
    "documents_sent_at" TIMESTAMP(3),
    "documents_sent_by_id" INTEGER,
    "confirmation_at" TIMESTAMP(3),
    "confirmation_by_id" INTEGER,
    "condo_boletos_sent_at" TIMESTAMP(3),
    "condo_boletos_sent_by_id" INTEGER,
    "forwarded_at" TIMESTAMP(3),
    "forwarded_by_id" INTEGER,
    "homologated_at" TIMESTAMP(3),
    "homologated_by_id" INTEGER,

    CONSTRAINT "negotiation_proposal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "negotiation_proposal_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominium"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_acordo_confirmado_por_id_fkey" FOREIGN KEY ("acordo_confirmado_por_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_advogado_responsavel_id_fkey" FOREIGN KEY ("advogado_responsavel_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_valores_definidos_por_id_fkey" FOREIGN KEY ("valores_definidos_por_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_valores_aprovados_por_id_fkey" FOREIGN KEY ("valores_aprovados_por_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_negotiation_queue_by_user_id_fkey" FOREIGN KEY ("negotiation_queue_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_legal_assumption_by_user_id_fkey" FOREIGN KEY ("legal_assumption_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_legal_assumption_referral_id_fkey" FOREIGN KEY ("legal_assumption_referral_id") REFERENCES "legal_case_referral"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_documents_sent_by_id_fkey" FOREIGN KEY ("documents_sent_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_confirmation_by_id_fkey" FOREIGN KEY ("confirmation_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_condo_boletos_sent_by_id_fkey" FOREIGN KEY ("condo_boletos_sent_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_forwarded_by_id_fkey" FOREIGN KEY ("forwarded_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_homologated_by_id_fkey" FOREIGN KEY ("homologated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "agreement_installment" (
    "id" VARCHAR(64) NOT NULL,
    "proposta_id" VARCHAR(64) NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "valor_previsto" DECIMAL(12,2) NOT NULL,
    "vencimento_em" DATE NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL,
    "criado_por_id" INTEGER NOT NULL,
    "cancelado_em" TIMESTAMP(3),

    CONSTRAINT "agreement_installment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "agreement_installment_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "negotiation_proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "agreement_installment_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominium"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "agreement_installment_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "agreement_installment_criado_por_id_fkey" FOREIGN KEY ("criado_por_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "debt_settlement" (
    "id" SERIAL NOT NULL,
    "debt_id" INTEGER NOT NULL,
    "unit_id" INTEGER NOT NULL,
    "settled_at" TIMESTAMP(3) NOT NULL,
    "paid_amount" DECIMAL(12,2) NOT NULL,
    "proposal_id" VARCHAR(64),
    "confirmed_by_user_id" INTEGER,
    "unit_situation_before" VARCHAR(64),
    "unit_situation_after" VARCHAR(64),
    "source" VARCHAR(32) NOT NULL,
    "notes" TEXT,

    CONSTRAINT "debt_settlement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "debt_settlement_debt_id_fkey" FOREIGN KEY ("debt_id") REFERENCES "debt"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "debt_settlement_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "unit"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "debt_settlement_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "negotiation_proposal"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "debt_settlement_confirmed_by_user_id_fkey" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "negotiation_next_step_decision" (
    "id" VARCHAR(64) NOT NULL,
    "proposal_id" VARCHAR(64) NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "decided_at" TIMESTAMP(3) NOT NULL,
    "action" VARCHAR(64) NOT NULL,
    "analysis_target" VARCHAR(32),
    "destination_label" VARCHAR(255) NOT NULL,
    "responsible_user_id" INTEGER,
    "legal_referral_id" VARCHAR(64),
    "notes" TEXT,
    "idempotency_key" VARCHAR(128) NOT NULL,

    CONSTRAINT "negotiation_next_step_decision_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "negotiation_next_step_decision_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "negotiation_proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "negotiation_next_step_decision_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominium"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negotiation_next_step_decision_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negotiation_next_step_decision_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negotiation_next_step_decision_responsible_user_id_fkey" FOREIGN KEY ("responsible_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negotiation_next_step_decision_legal_referral_id_fkey" FOREIGN KEY ("legal_referral_id") REFERENCES "legal_case_referral"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "negotiation_proposal_debt" (
    "id" SERIAL NOT NULL,
    "proposta_id" VARCHAR(64) NOT NULL,
    "debito_id" INTEGER NOT NULL,
    "valor_original_registrado" DECIMAL(12,2),
    "valor_negociado_alocado" DECIMAL(12,2),
    "desconto_concedido" DECIMAL(12,2),
    "valor_pago_confirmado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "saldo_restante" DECIMAL(12,2),
    "formalizado_em" TIMESTAMP(3),
    "formalizado_por_id" INTEGER,

    CONSTRAINT "negotiation_proposal_debt_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "negotiation_proposal_debt_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "negotiation_proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_debt_debito_id_fkey" FOREIGN KEY ("debito_id") REFERENCES "debt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_debt_formalizado_por_id_fkey" FOREIGN KEY ("formalizado_por_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "agreement_payment" (
    "id" VARCHAR(64) NOT NULL,
    "proposta_id" VARCHAR(64) NOT NULL,
    "parcela_id" VARCHAR(64) NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "data_pagamento" TIMESTAMP(3) NOT NULL,
    "referencia_comprovante" VARCHAR(255),
    "confirmacao" VARCHAR(32) NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL,
    "registrado_por_id" INTEGER NOT NULL,

    CONSTRAINT "agreement_payment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "agreement_payment_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "negotiation_proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "agreement_payment_parcela_id_fkey" FOREIGN KEY ("parcela_id") REFERENCES "agreement_installment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "agreement_payment_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "agreement_payment_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "negotiation_proposal_debt_financial_change" (
    "id" SERIAL NOT NULL,
    "vinculo_id" INTEGER NOT NULL,
    "debito_id" INTEGER NOT NULL,
    "proposta_id" VARCHAR(64) NOT NULL,
    "campo" VARCHAR(64) NOT NULL,
    "valor_anterior" TEXT,
    "valor_novo" TEXT,
    "usuario_id" INTEGER,
    "alterado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observacoes" TEXT,

    CONSTRAINT "negotiation_proposal_debt_financial_change_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "negotiation_proposal_debt_financial_change_vinculo_id_fkey" FOREIGN KEY ("vinculo_id") REFERENCES "negotiation_proposal_debt"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_debt_financial_change_debito_id_fkey" FOREIGN KEY ("debito_id") REFERENCES "debt"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_debt_financial_change_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "negotiation_proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "negotiation_proposal_debt_financial_change_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "negotiation_next_step_decision_proposal_id_key" ON "negotiation_next_step_decision"("proposal_id");
-- CreateIndex
CREATE UNIQUE INDEX "negotiation_next_step_decision_idempotency_key_key" ON "negotiation_next_step_decision"("idempotency_key");
-- CreateIndex
CREATE UNIQUE INDEX "negotiation_proposal_debt_proposta_id_debito_id_key" ON "negotiation_proposal_debt"("proposta_id", "debito_id");
-- CreateIndex
CREATE UNIQUE INDEX "agreement_installment_proposta_id_numero_key" ON "agreement_installment"("proposta_id", "numero");
-- CreateIndex
CREATE UNIQUE INDEX "internal_notification_chave_idempotencia_key" ON "internal_notification"("chave_idempotencia");
-- CreateIndex
CREATE UNIQUE INDEX "user_push_token_fcm_token_key" ON "user_push_token"("fcm_token");
-- CreateIndex
CREATE INDEX "user_push_token_usuario_id_idx" ON "user_push_token"("usuario_id");
