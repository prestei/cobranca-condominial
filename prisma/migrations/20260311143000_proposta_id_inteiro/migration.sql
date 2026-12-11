-- Id numérico em proposta_negociacao (substitui UUID texto).

DELETE FROM "acordo_pagamento";
DELETE FROM "acordo_parcela";
DELETE FROM "proposta_debito_hist_fin";
DELETE FROM "proposta_negociacao_debito";
DELETE FROM "negociacao_proximo_passo";
UPDATE "quitacao_debito" SET "proposta_id" = NULL;
DELETE FROM "proposta_negociacao";

ALTER TABLE "quitacao_debito" DROP CONSTRAINT IF EXISTS "quitacao_debito_proposta_id_fkey";
ALTER TABLE "quitacao_debito" DROP CONSTRAINT IF EXISTS "quitacao_debito_proposal_id_fkey";
ALTER TABLE "negociacao_proximo_passo" DROP CONSTRAINT IF EXISTS "negociacao_proximo_passo_proposta_id_fkey";
ALTER TABLE "negociacao_proximo_passo" DROP CONSTRAINT IF EXISTS "negociacao_proximo_passo_proposal_id_fkey";
ALTER TABLE "proposta_negociacao_debito" DROP CONSTRAINT IF EXISTS "proposta_negociacao_debito_proposta_id_fkey";
ALTER TABLE "proposta_debito_hist_fin" DROP CONSTRAINT IF EXISTS "proposta_debito_hist_fin_proposta_id_fkey";
ALTER TABLE "acordo_parcela" DROP CONSTRAINT IF EXISTS "acordo_parcela_proposta_id_fkey";
ALTER TABLE "acordo_pagamento" DROP CONSTRAINT IF EXISTS "acordo_pagamento_proposta_id_fkey";

DROP TABLE "proposta_negociacao";

CREATE TABLE "proposta_negociacao" (
    "id" SERIAL NOT NULL,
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

    CONSTRAINT "proposta_negociacao_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "negociacao_proximo_passo" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL;
ALTER TABLE "proposta_negociacao_debito" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL;
ALTER TABLE "proposta_debito_hist_fin" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL;
ALTER TABLE "acordo_parcela" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL;
ALTER TABLE "acordo_pagamento" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL;
ALTER TABLE "quitacao_debito" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL;

ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_acordo_confirmado_por_id_fkey" FOREIGN KEY ("acordo_confirmado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_advogado_responsavel_id_fkey" FOREIGN KEY ("advogado_responsavel_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_valores_definidos_por_id_fkey" FOREIGN KEY ("valores_definidos_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_valores_aprovados_por_id_fkey" FOREIGN KEY ("valores_aprovados_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_fila_negociacao_por_usuario_id_fkey" FOREIGN KEY ("fila_negociacao_por_usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_assuncao_juridica_por_usuario_id_fkey" FOREIGN KEY ("assuncao_juridica_por_usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_assuncao_juridica_encaminhamento_id_fkey" FOREIGN KEY ("assuncao_juridica_encaminhamento_id") REFERENCES "encaminhamento_juridico"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_documentos_enviados_por_id_fkey" FOREIGN KEY ("documentos_enviados_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_confirmacao_por_id_fkey" FOREIGN KEY ("confirmacao_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_boletos_condominio_enviados_por_id_fkey" FOREIGN KEY ("boletos_condominio_enviados_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_encaminhado_por_id_fkey" FOREIGN KEY ("encaminhado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_homologado_por_id_fkey" FOREIGN KEY ("homologado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "quitacao_debito" ADD CONSTRAINT "quitacao_debito_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "negociacao_proximo_passo" ADD CONSTRAINT "negociacao_proximo_passo_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "proposta_negociacao_debito" ADD CONSTRAINT "proposta_negociacao_debito_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "proposta_debito_hist_fin" ADD CONSTRAINT "proposta_debito_hist_fin_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "acordo_parcela" ADD CONSTRAINT "acordo_parcela_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "acordo_pagamento" ADD CONSTRAINT "acordo_pagamento_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

SELECT setval(pg_get_serial_sequence('proposta_negociacao', 'id'), 1, false);