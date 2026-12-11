-- Conversão legada UUID/texto → INTEGER em proposta_negociacao.
-- Bancos já com id INTEGER (incl. os criados por 20260307131500_initial) não alteram nada.
-- Tabelas opcionais usam to_regclass para não falhar em schemas parciais de produção.

DO $$
DECLARE
  id_type text;
BEGIN
  SELECT c.data_type
    INTO id_type
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'proposta_negociacao'
    AND c.column_name = 'id';

  IF id_type IS NULL THEN
    RAISE EXCEPTION 'tabela proposta_negociacao não existe';
  END IF;

  IF id_type IN ('integer', 'bigint') THEN
    RAISE NOTICE 'proposta_negociacao.id já é % — migration no-op', id_type;
    RETURN;
  END IF;

  IF to_regclass('public.acordo_pagamento') IS NOT NULL THEN
    EXECUTE 'DELETE FROM "acordo_pagamento"';
  END IF;
  IF to_regclass('public.acordo_parcela') IS NOT NULL THEN
    EXECUTE 'DELETE FROM "acordo_parcela"';
  END IF;
  IF to_regclass('public.proposta_debito_hist_fin') IS NOT NULL THEN
    EXECUTE 'DELETE FROM "proposta_debito_hist_fin"';
  END IF;
  IF to_regclass('public.proposta_negociacao_debito') IS NOT NULL THEN
    EXECUTE 'DELETE FROM "proposta_negociacao_debito"';
  END IF;
  IF to_regclass('public.negociacao_proximo_passo') IS NOT NULL THEN
    EXECUTE 'DELETE FROM "negociacao_proximo_passo"';
  END IF;
  IF to_regclass('public.quitacao_debito') IS NOT NULL THEN
    EXECUTE 'UPDATE "quitacao_debito" SET "proposta_id" = NULL';
  END IF;
  DELETE FROM "proposta_negociacao";

  IF to_regclass('public.quitacao_debito') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "quitacao_debito" DROP CONSTRAINT IF EXISTS "quitacao_debito_proposta_id_fkey"';
    EXECUTE 'ALTER TABLE "quitacao_debito" DROP CONSTRAINT IF EXISTS "quitacao_debito_proposal_id_fkey"';
  END IF;
  IF to_regclass('public.negociacao_proximo_passo') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "negociacao_proximo_passo" DROP CONSTRAINT IF EXISTS "negociacao_proximo_passo_proposta_id_fkey"';
    EXECUTE 'ALTER TABLE "negociacao_proximo_passo" DROP CONSTRAINT IF EXISTS "negociacao_proximo_passo_proposal_id_fkey"';
  END IF;
  IF to_regclass('public.proposta_negociacao_debito') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "proposta_negociacao_debito" DROP CONSTRAINT IF EXISTS "proposta_negociacao_debito_proposta_id_fkey"';
  END IF;
  IF to_regclass('public.proposta_debito_hist_fin') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "proposta_debito_hist_fin" DROP CONSTRAINT IF EXISTS "proposta_debito_hist_fin_proposta_id_fkey"';
  END IF;
  IF to_regclass('public.acordo_parcela') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "acordo_parcela" DROP CONSTRAINT IF EXISTS "acordo_parcela_proposta_id_fkey"';
  END IF;
  IF to_regclass('public.acordo_pagamento') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "acordo_pagamento" DROP CONSTRAINT IF EXISTS "acordo_pagamento_proposta_id_fkey"';
  END IF;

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

  IF to_regclass('public.negociacao_proximo_passo') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "negociacao_proximo_passo" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL';
  END IF;
  IF to_regclass('public.proposta_negociacao_debito') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "proposta_negociacao_debito" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL';
  END IF;
  IF to_regclass('public.proposta_debito_hist_fin') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "proposta_debito_hist_fin" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL';
  END IF;
  IF to_regclass('public.acordo_parcela') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "acordo_parcela" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL';
  END IF;
  IF to_regclass('public.acordo_pagamento') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "acordo_pagamento" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL';
  END IF;
  IF to_regclass('public.quitacao_debito') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "quitacao_debito" ALTER COLUMN "proposta_id" TYPE INTEGER USING NULL';
  END IF;

  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_condominio_id_fkey" FOREIGN KEY ("condominio_id") REFERENCES "condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_acordo_confirmado_por_id_fkey" FOREIGN KEY ("acordo_confirmado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_advogado_responsavel_id_fkey" FOREIGN KEY ("advogado_responsavel_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_valores_definidos_por_id_fkey" FOREIGN KEY ("valores_definidos_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_valores_aprovados_por_id_fkey" FOREIGN KEY ("valores_aprovados_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_fila_negociacao_por_usuario_id_fkey" FOREIGN KEY ("fila_negociacao_por_usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_assuncao_juridica_por_usuario_id_fkey" FOREIGN KEY ("assuncao_juridica_por_usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  IF to_regclass('public.encaminhamento_juridico') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_assuncao_juridica_encaminhamento_id_fkey" FOREIGN KEY ("assuncao_juridica_encaminhamento_id") REFERENCES "encaminhamento_juridico"("id") ON DELETE SET NULL ON UPDATE CASCADE';
  END IF;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_documentos_enviados_por_id_fkey" FOREIGN KEY ("documentos_enviados_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_confirmacao_por_id_fkey" FOREIGN KEY ("confirmacao_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_boletos_condominio_enviados_por_id_fkey" FOREIGN KEY ("boletos_condominio_enviados_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_encaminhado_por_id_fkey" FOREIGN KEY ("encaminhado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "proposta_negociacao" ADD CONSTRAINT "proposta_negociacao_homologado_por_id_fkey" FOREIGN KEY ("homologado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

  IF to_regclass('public.quitacao_debito') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "quitacao_debito" ADD CONSTRAINT "quitacao_debito_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE SET NULL ON UPDATE CASCADE';
  END IF;
  IF to_regclass('public.negociacao_proximo_passo') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "negociacao_proximo_passo" ADD CONSTRAINT "negociacao_proximo_passo_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE';
  END IF;
  IF to_regclass('public.proposta_negociacao_debito') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "proposta_negociacao_debito" ADD CONSTRAINT "proposta_negociacao_debito_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE';
  END IF;
  IF to_regclass('public.proposta_debito_hist_fin') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "proposta_debito_hist_fin" ADD CONSTRAINT "proposta_debito_hist_fin_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE';
  END IF;
  IF to_regclass('public.acordo_parcela') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "acordo_parcela" ADD CONSTRAINT "acordo_parcela_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE';
  END IF;
  IF to_regclass('public.acordo_pagamento') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE "acordo_pagamento" ADD CONSTRAINT "acordo_pagamento_proposta_id_fkey" FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE';
  END IF;

  PERFORM setval(pg_get_serial_sequence('proposta_negociacao', 'id'), 1, false);
END $$;
