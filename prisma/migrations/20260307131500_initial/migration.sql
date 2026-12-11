-- Migração inicial única: espelha prisma/schema.prisma (PT, sem @map).
-- Banco novo: `prisma migrate deploy`. Sem renomeações incrementais.

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "cargo" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(255),
    "descricao" VARCHAR(255),
    "permissao_json" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cargo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario" (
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
    "foto_perfil" TEXT,
    "ultimo_acesso_em" TIMESTAMP(3),

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "usuario_cargo_id_fkey" FOREIGN KEY ("cargo_id") REFERENCES "cargo"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "condominio" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(255),
    "identificador_externo" VARCHAR(255),
    "situacao" VARCHAR(32) NOT NULL DEFAULT 'Ativo',
    "advogados_json" TEXT,
    "administradora" VARCHAR(255),
    "estado" VARCHAR(255),
    "cidade" VARCHAR(255),
    "cep" VARCHAR(255),
    "logradouro" VARCHAR(255),
    "numero" TEXT,
    "complemento" VARCHAR(255),
    "observacao" TEXT,
    "dias_rastreamento_inadimplencia" INTEGER,
    "valores_emitidos_json" TEXT,
    "disparo_whatsapp_ativo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "condominio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unidade" (
    "id" SERIAL NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "identificacao" VARCHAR(64) NOT NULL,
    "bloco" VARCHAR(64),
    "tipo" VARCHAR(64) NOT NULL,
    "situacao_unidade" VARCHAR(32) NOT NULL DEFAULT 'Ativa',
    "situacao" VARCHAR(64) NOT NULL DEFAULT 'Sem cobrança',

    CONSTRAINT "unidade_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "unidade_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "responsavel" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(255) NOT NULL,
    "cpf_cnpj" VARCHAR(64) NOT NULL,
    "tipo_pessoa" VARCHAR(32) NOT NULL,
    "telefone" VARCHAR(64),
    "telefone_whatsapp" VARCHAR(64),
    "email" VARCHAR(255),
    "endereco" TEXT,
    "observacoes" TEXT,

    CONSTRAINT "responsavel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unidade_responsavel" (
    "id" SERIAL NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "responsavel_id" INTEGER NOT NULL,
    "tipo_vinculo" VARCHAR(64) NOT NULL,
    "principal" BOOLEAN DEFAULT true,
    "observacoes" TEXT,

    CONSTRAINT "unidade_responsavel_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "unidade_responsavel_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "unidade_responsavel_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "responsavel"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "debito" (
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
    "honorarios" DECIMAL(12,2),
    "valor_atualizado" DECIMAL(12,2),
    "situacao" VARCHAR(32) NOT NULL,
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

    CONSTRAINT "debito_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "debito_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "debito_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "debito_usuario_situacao_operacional_id_fkey" FOREIGN KEY ("usuario_situacao_operacional_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "quitacao_debito" (
    "id" SERIAL NOT NULL,
    "debito_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "quitado_em" TIMESTAMP(3) NOT NULL,
    "valor_pago" DECIMAL(12,2) NOT NULL,
    "proposta_id" VARCHAR(64),
    "confirmado_por_usuario_id" INTEGER,
    "situacao_unidade_antes" VARCHAR(64),
    "situacao_unidade_depois" VARCHAR(64),
    "origem" VARCHAR(32) NOT NULL,
    "observacoes" TEXT,

    CONSTRAINT "quitacao_debito_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "quitacao_debito_debito_id_fkey" FOREIGN KEY ("debito_id") REFERENCES "debito"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "quitacao_debito_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "quitacao_debito_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "quitacao_debito_confirmado_por_usuario_id_fkey" FOREIGN KEY ("confirmado_por_usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "debito_hist_situacao" (
    "id" SERIAL NOT NULL,
    "debito_id" INTEGER NOT NULL,
    "situacao_anterior" VARCHAR(32),
    "situacao_nova" VARCHAR(32) NOT NULL,
    "usuario_id" INTEGER,
    "alterado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observacoes" TEXT,

    CONSTRAINT "debito_hist_situacao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "debito_hist_situacao_debito_id_fkey" FOREIGN KEY ("debito_id") REFERENCES "debito"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "debito_hist_situacao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "unidade_periodo_inadimplencia" (
    "id" SERIAL NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "inicio_em" DATE NOT NULL,
    "fim_em" DATE,
    "usuario_abertura_id" INTEGER,
    "usuario_encerramento_id" INTEGER,

    CONSTRAINT "unidade_periodo_inadimplencia_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "unidade_periodo_inadimplencia_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "unidade_periodo_inadimplencia_usuario_abertura_id_fkey" FOREIGN KEY ("usuario_abertura_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "unidade_periodo_inadimplencia_usuario_encerramento_id_fkey" FOREIGN KEY ("usuario_encerramento_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "importacao" (
    "id" SERIAL NOT NULL,
    "processo_id" VARCHAR(64),
    "origem" VARCHAR(64),
    "tipo" VARCHAR(64) NOT NULL,
    "arquivo" VARCHAR(512),
    "situacao" VARCHAR(64) NOT NULL,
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

    CONSTRAINT "importacao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "importacao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "importacao_usuario_aprovacao_id_fkey" FOREIGN KEY ("usuario_aprovacao_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "log_auditoria" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER,
    "entidade" VARCHAR(64) NOT NULL,
    "registro_id" VARCHAR(64),
    "acao" VARCHAR(32) NOT NULL,
    "dados_anteriores" TEXT,
    "dados_novos" TEXT,
    "campos_alterados" TEXT,
    "ip" VARCHAR(64),
    "agente_usuario" TEXT,
    "data_hora" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "log_auditoria_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "log_auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "atribuicao_cobranca" (
    "id" SERIAL NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "atendente_id" INTEGER NOT NULL,
    "atribuido_por_id" INTEGER NOT NULL,
    "atribuido_em" TIMESTAMP(3) NOT NULL,
    "encerrado_em" TIMESTAMP(3),
    "motivo" TEXT,
    "anterior_atendente_id" INTEGER,

    CONSTRAINT "atribuicao_cobranca_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "atribuicao_cobranca_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "atribuicao_cobranca_atendente_id_fkey" FOREIGN KEY ("atendente_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "atribuicao_cobranca_atribuido_por_id_fkey" FOREIGN KEY ("atribuido_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "atribuicao_cobranca_anterior_atendente_id_fkey" FOREIGN KEY ("anterior_atendente_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "atendimento" (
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
    "situacao" VARCHAR(32) NOT NULL,
    "data_proxima_acao" TIMESTAMP(3),
    "proxima_acao" VARCHAR(255),
    "retorno_concluido_em" TIMESTAMP(3),
    "retorno_concluido_por_id" INTEGER,

    CONSTRAINT "atendimento_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "atendimento_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "atendimento_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "responsavel"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "atendimento_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "atendimento_retorno_concluido_por_id_fkey" FOREIGN KEY ("retorno_concluido_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "regra_negociacao_advogado" (
    "usuario_id" INTEGER NOT NULL,
    "desconto_maximo_percent" DECIMAL(5,2) NOT NULL DEFAULT 30,
    "parcelas_maximas" INTEGER NOT NULL DEFAULT 24,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    "atualizado_por_id" INTEGER,

    CONSTRAINT "regra_negociacao_advogado_pkey" PRIMARY KEY ("usuario_id"),
    CONSTRAINT "regra_negociacao_advogado_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "regra_negociacao_advogado_atualizado_por_id_fkey" FOREIGN KEY ("atualizado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "proposta_negociacao" (
    "id" VARCHAR(64) NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL,
    "situacao" VARCHAR(32) NOT NULL,
    "valor_proposto" DECIMAL(12,2) NOT NULL,
    "valor_entrada" DECIMAL(12,2) NOT NULL DEFAULT 0,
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
    "fila_negociacao_em" TIMESTAMP(3),
    "fila_negociacao_por_usuario_id" INTEGER,
    "assuncao_juridica_em" TIMESTAMP(3),
    "assuncao_juridica_por_usuario_id" INTEGER,
    "assuncao_juridica_encaminhamento_id" VARCHAR(64),
    "documentos_enviados_em" TIMESTAMP(3),
    "documentos_enviados_por_id" INTEGER,
    "confirmacao_em" TIMESTAMP(3),
    "confirmacao_por_id" INTEGER,
    "boletos_condominio_enviados_em" TIMESTAMP(3),
    "boletos_condominio_enviados_por_id" INTEGER,
    "encaminhado_em" TIMESTAMP(3),
    "encaminhado_por_id" INTEGER,
    "homologado_em" TIMESTAMP(3),
    "homologado_por_id" INTEGER,
    "minuta_id_documento_google" VARCHAR(128),
    "minuta_google_document_em" TIMESTAMP(3),

    CONSTRAINT "proposta_negociacao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "proposta_negociacao_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_acordo_confirmado_por_id_fkey" FOREIGN KEY ("acordo_confirmado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_advogado_responsavel_id_fkey" FOREIGN KEY ("advogado_responsavel_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_valores_definidos_por_id_fkey" FOREIGN KEY ("valores_definidos_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_valores_aprovados_por_id_fkey" FOREIGN KEY ("valores_aprovados_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_fila_negociacao_por_usuario_id_fkey" FOREIGN KEY ("fila_negociacao_por_usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_assuncao_juridica_por_usuario_id_fkey" FOREIGN KEY ("assuncao_juridica_por_usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_assuncao_juridica_encaminhamento_id_fkey" FOREIGN KEY ("assuncao_juridica_encaminhamento_id") REFERENCES "encaminhamento_juridico"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_documentos_enviados_por_id_fkey" FOREIGN KEY ("documentos_enviados_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_confirmacao_por_id_fkey" FOREIGN KEY ("confirmacao_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_boletos_condominio_enviados_por_id_fkey" FOREIGN KEY ("boletos_condominio_enviados_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_encaminhado_por_id_fkey" FOREIGN KEY ("encaminhado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_homologado_por_id_fkey" FOREIGN KEY ("homologado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "negociacao_proximo_passo" (
    "id" VARCHAR(64) NOT NULL,
    "proposta_id" VARCHAR(64) NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "decidido_em" TIMESTAMP(3) NOT NULL,
    "acao" VARCHAR(64) NOT NULL,
    "alvo_analise" VARCHAR(32),
    "rotulo_destino" VARCHAR(255) NOT NULL,
    "usuario_responsavel_id" INTEGER,
    "encaminhamento_juridico_id" VARCHAR(64),
    "observacoes" TEXT,
    "chave_idempotencia" VARCHAR(128) NOT NULL,

    CONSTRAINT "negociacao_proximo_passo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "negociacao_proximo_passo_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "negociacao_proximo_passo_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negociacao_proximo_passo_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negociacao_proximo_passo_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "negociacao_proximo_passo_usuario_responsavel_id_fkey" FOREIGN KEY ("usuario_responsavel_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "negociacao_proximo_passo_encaminhamento_juridico_id_fkey" FOREIGN KEY ("encaminhamento_juridico_id") REFERENCES "encaminhamento_juridico"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "proposta_negociacao_debito" (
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

    CONSTRAINT "proposta_negociacao_debito_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "proposta_negociacao_debito_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_debito_debito_id_fkey" FOREIGN KEY ("debito_id") REFERENCES "debito"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "proposta_negociacao_debito_formalizado_por_id_fkey" FOREIGN KEY ("formalizado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "proposta_debito_hist_fin" (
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

    CONSTRAINT "proposta_debito_hist_fin_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "proposta_debito_hist_fin_vinculo_id_fkey" FOREIGN KEY ("vinculo_id") REFERENCES "proposta_negociacao_debito"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "proposta_debito_hist_fin_debito_id_fkey" FOREIGN KEY ("debito_id") REFERENCES "debito"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "proposta_debito_hist_fin_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "proposta_debito_hist_fin_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "acordo_parcela" (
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

    CONSTRAINT "acordo_parcela_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "acordo_parcela_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "acordo_parcela_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "acordo_parcela_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "acordo_parcela_criado_por_id_fkey" FOREIGN KEY ("criado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "acordo_pagamento" (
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

    CONSTRAINT "acordo_pagamento_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "acordo_pagamento_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "acordo_pagamento_parcela_id_fkey" FOREIGN KEY ("parcela_id") REFERENCES "acordo_parcela"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "acordo_pagamento_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "acordo_pagamento_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "encaminhamento_juridico" (
    "id" VARCHAR(64) NOT NULL,
    "condominio_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "encaminhado_em" TIMESTAMP(3) NOT NULL,
    "situacao" VARCHAR(64) NOT NULL,
    "advogado_responsavel" VARCHAR(255) NOT NULL,
    "observacoes" TEXT,
    "debito_ids_json" TEXT,
    "resumo_contexto" TEXT,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    "atualizado_por_id" INTEGER NOT NULL,

    CONSTRAINT "encaminhamento_juridico_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "encaminhamento_juridico_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "encaminhamento_juridico_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "encaminhamento_juridico_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "encaminhamento_juridico_atualizado_por_id_fkey" FOREIGN KEY ("atualizado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "documento_juridico" (
    "id" VARCHAR(64) NOT NULL,
    "encaminhamento_id" VARCHAR(64) NOT NULL,
    "titulo" VARCHAR(255) NOT NULL,
    "descricao" TEXT,
    "referencia_arquivo" VARCHAR(512),
    "registrado_em" TIMESTAMP(3) NOT NULL,
    "registrado_por_id" INTEGER NOT NULL,

    CONSTRAINT "documento_juridico_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "documento_juridico_encaminhamento_id_fkey" FOREIGN KEY ("encaminhamento_id") REFERENCES "encaminhamento_juridico"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "documento_juridico_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "notificacao_interna" (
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

    CONSTRAINT "notificacao_interna_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notificacao_interna_destinatario_id_fkey" FOREIGN KEY ("destinatario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "falha_notificacao" (
    "id" SERIAL NOT NULL,
    "chave_idempotencia" VARCHAR(255) NOT NULL,
    "evento" VARCHAR(64) NOT NULL,
    "destinatario_id" INTEGER NOT NULL,
    "erro" TEXT NOT NULL,
    "ocorrido_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "falha_notificacao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "falha_notificacao_destinatario_id_fkey" FOREIGN KEY ("destinatario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "usuario_token_push" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "token_fcm" VARCHAR(512) NOT NULL,
    "agente_usuario" VARCHAR(512),
    "criado_em" TIMESTAMP(3) NOT NULL,
    "ultimo_uso_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuario_token_push_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "usuario_token_push_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "configuracao_app" (
    "chave" VARCHAR(128) NOT NULL,
    "valor" JSONB NOT NULL,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuracao_app_pkey" PRIMARY KEY ("chave")
);

-- CreateTable
CREATE TABLE "acordo_modelo_minuta" (
    "id" VARCHAR(64) NOT NULL,
    "titulo" VARCHAR(255) NOT NULL,
    "tipo" VARCHAR(64) NOT NULL,
    "id_documento_google" VARCHAR(128),
    "padrao" BOOLEAN NOT NULL DEFAULT false,
    "condominios_json" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criado_por_id" INTEGER,

    CONSTRAINT "acordo_modelo_minuta_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "acordo_modelo_minuta_criado_por_id_fkey" FOREIGN KEY ("criado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "whatsapp_disparo_lote" (
    "id" SERIAL NOT NULL,
    "situacao" VARCHAR(32) NOT NULL,
    "gerado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aprovado_por_usuario_id" INTEGER,
    "aprovado_em" TIMESTAMPTZ(6),

    CONSTRAINT "whatsapp_disparo_lote_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "whatsapp_disparo_lote_aprovado_por_usuario_id_fkey" FOREIGN KEY ("aprovado_por_usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "whatsapp_disparo_item" (
    "id" SERIAL NOT NULL,
    "lote_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "debito_id" INTEGER NOT NULL,
    "telefone" VARCHAR(32) NOT NULL,
    "incluido" BOOLEAN NOT NULL DEFAULT true,
    "situacao" VARCHAR(32) NOT NULL,
    "chave_idempotencia" VARCHAR(255) NOT NULL,
    "erro" TEXT,
    "enviado_em" TIMESTAMPTZ(6),
    "payload_resposta" JSONB,
    "nome_titular" VARCHAR(255),
    "nome_condominio" VARCHAR(255),
    "rotulo_unidade" VARCHAR(64),
    "dias_atraso" INTEGER,
    "referencia_debito" VARCHAR(64),
    "variaveis_template" JSONB,

    CONSTRAINT "whatsapp_disparo_item_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "whatsapp_disparo_item_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "whatsapp_disparo_lote"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "unit_condominio_id_idx" ON "unidade"("condominio_id");

-- CreateIndex
CREATE INDEX "debt_condominio_id_idx" ON "debito"("condominio_id");

-- CreateIndex
CREATE INDEX "debt_unidade_id_idx" ON "debito"("unidade_id");

-- CreateIndex
CREATE UNIQUE INDEX "negociacao_proximo_passo_proposta_id_key" ON "negociacao_proximo_passo"("proposta_id");

-- CreateIndex
CREATE UNIQUE INDEX "negociacao_proximo_passo_chave_idempotencia_key" ON "negociacao_proximo_passo"("chave_idempotencia");

-- CreateIndex
CREATE UNIQUE INDEX "negotiation_proposal_debt_proposta_id_debito_id_key" ON "proposta_negociacao_debito"("proposta_id", "debito_id");

-- CreateIndex
CREATE UNIQUE INDEX "agreement_installment_proposta_id_numero_key" ON "acordo_parcela"("proposta_id", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "notificacao_interna_chave_idempotencia_key" ON "notificacao_interna"("chave_idempotencia");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_token_push_token_fcm_key" ON "usuario_token_push"("token_fcm");

-- CreateIndex
CREATE INDEX "user_push_token_usuario_id_idx" ON "usuario_token_push"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_disparo_item_chave_idempotencia_key" ON "whatsapp_disparo_item"("chave_idempotencia");

-- CreateIndex
CREATE INDEX "whatsapp_disparo_item_lote_id_idx" ON "whatsapp_disparo_item"("lote_id");













































































