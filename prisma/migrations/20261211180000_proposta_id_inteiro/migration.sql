-- Converte proposta_negociacao.id (e FKs proposta_id) de texto/UUID → INTEGER.
-- Preserva dados via mapa old_id → new_id. No-op se já for integer.

DO $$
DECLARE
  id_type text;
BEGIN
  SELECT c.data_type INTO id_type
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'proposta_negociacao'
    AND c.column_name = 'id';

  IF id_type IS NULL THEN
    RAISE NOTICE 'proposta_negociacao ausente — skip conversão de id';
    RETURN;
  END IF;

  IF id_type IN ('integer', 'bigint') THEN
    RAISE NOTICE 'proposta_negociacao.id já é % — skip', id_type;
    RETURN;
  END IF;

  CREATE TEMP TABLE _proposta_id_map (
    old_id text PRIMARY KEY,
    new_id integer NOT NULL
  ) ON COMMIT DROP;

  ALTER TABLE "proposta_negociacao" ADD COLUMN "id_int" SERIAL;

  INSERT INTO _proposta_id_map (old_id, new_id)
  SELECT id::text, id_int FROM "proposta_negociacao";

  -- Dropar FKs que apontam para proposta_negociacao(id)
  IF to_regclass('public.quitacao_debito') IS NOT NULL THEN
    ALTER TABLE "quitacao_debito" DROP CONSTRAINT IF EXISTS "quitacao_debito_proposta_id_fkey";
    ALTER TABLE "quitacao_debito" DROP CONSTRAINT IF EXISTS "quitacao_debito_proposal_id_fkey";
  END IF;
  IF to_regclass('public.negociacao_proximo_passo') IS NOT NULL THEN
    ALTER TABLE "negociacao_proximo_passo" DROP CONSTRAINT IF EXISTS "negociacao_proximo_passo_proposta_id_fkey";
    ALTER TABLE "negociacao_proximo_passo" DROP CONSTRAINT IF EXISTS "negociacao_proximo_passo_proposal_id_fkey";
    ALTER TABLE "negociacao_proximo_passo" DROP CONSTRAINT IF EXISTS "negotiation_next_step_decision_proposal_id_fkey";
  END IF;
  IF to_regclass('public.proposta_negociacao_debito') IS NOT NULL THEN
    ALTER TABLE "proposta_negociacao_debito" DROP CONSTRAINT IF EXISTS "proposta_negociacao_debito_proposta_id_fkey";
    ALTER TABLE "proposta_negociacao_debito" DROP CONSTRAINT IF EXISTS "negotiation_proposal_debt_proposta_id_fkey";
  END IF;
  IF to_regclass('public.proposta_debito_hist_fin') IS NOT NULL THEN
    ALTER TABLE "proposta_debito_hist_fin" DROP CONSTRAINT IF EXISTS "proposta_debito_hist_fin_proposta_id_fkey";
    ALTER TABLE "proposta_debito_hist_fin" DROP CONSTRAINT IF EXISTS "negotiation_proposal_debt_financial_change_proposta_id_fkey";
  END IF;
  IF to_regclass('public.acordo_parcela') IS NOT NULL THEN
    ALTER TABLE "acordo_parcela" DROP CONSTRAINT IF EXISTS "acordo_parcela_proposta_id_fkey";
    ALTER TABLE "acordo_parcela" DROP CONSTRAINT IF EXISTS "agreement_installment_proposta_id_fkey";
  END IF;
  IF to_regclass('public.acordo_pagamento') IS NOT NULL THEN
    ALTER TABLE "acordo_pagamento" DROP CONSTRAINT IF EXISTS "acordo_pagamento_proposta_id_fkey";
    ALTER TABLE "acordo_pagamento" DROP CONSTRAINT IF EXISTS "agreement_payment_proposta_id_fkey";
  END IF;

  -- Trocar PK
  ALTER TABLE "proposta_negociacao" DROP CONSTRAINT IF EXISTS "proposta_negociacao_pkey";
  ALTER TABLE "proposta_negociacao" DROP CONSTRAINT IF EXISTS "negotiation_proposal_pkey";
  ALTER TABLE "proposta_negociacao" DROP COLUMN "id";
  ALTER TABLE "proposta_negociacao" RENAME COLUMN "id_int" TO "id";
  ALTER TABLE "proposta_negociacao" ADD PRIMARY KEY ("id");

  -- Atualizar FKs filhas
  IF to_regclass('public.negociacao_proximo_passo') IS NOT NULL THEN
    ALTER TABLE "negociacao_proximo_passo" ADD COLUMN "proposta_id_int" INTEGER;
    UPDATE "negociacao_proximo_passo" n
      SET "proposta_id_int" = m.new_id
      FROM _proposta_id_map m
      WHERE n."proposta_id"::text = m.old_id;
    ALTER TABLE "negociacao_proximo_passo" DROP COLUMN "proposta_id";
    ALTER TABLE "negociacao_proximo_passo" RENAME COLUMN "proposta_id_int" TO "proposta_id";
    ALTER TABLE "negociacao_proximo_passo"
      ADD CONSTRAINT "negociacao_proximo_passo_proposta_id_fkey"
      FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF to_regclass('public.proposta_negociacao_debito') IS NOT NULL THEN
    ALTER TABLE "proposta_negociacao_debito" ADD COLUMN "proposta_id_int" INTEGER;
    UPDATE "proposta_negociacao_debito" n
      SET "proposta_id_int" = m.new_id
      FROM _proposta_id_map m
      WHERE n."proposta_id"::text = m.old_id;
    ALTER TABLE "proposta_negociacao_debito" DROP COLUMN "proposta_id";
    ALTER TABLE "proposta_negociacao_debito" RENAME COLUMN "proposta_id_int" TO "proposta_id";
    ALTER TABLE "proposta_negociacao_debito"
      ADD CONSTRAINT "proposta_negociacao_debito_proposta_id_fkey"
      FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF to_regclass('public.proposta_debito_hist_fin') IS NOT NULL THEN
    ALTER TABLE "proposta_debito_hist_fin" ADD COLUMN "proposta_id_int" INTEGER;
    UPDATE "proposta_debito_hist_fin" n
      SET "proposta_id_int" = m.new_id
      FROM _proposta_id_map m
      WHERE n."proposta_id"::text = m.old_id;
    ALTER TABLE "proposta_debito_hist_fin" DROP COLUMN "proposta_id";
    ALTER TABLE "proposta_debito_hist_fin" RENAME COLUMN "proposta_id_int" TO "proposta_id";
    ALTER TABLE "proposta_debito_hist_fin"
      ADD CONSTRAINT "proposta_debito_hist_fin_proposta_id_fkey"
      FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF to_regclass('public.acordo_parcela') IS NOT NULL THEN
    ALTER TABLE "acordo_parcela" ADD COLUMN "proposta_id_int" INTEGER;
    UPDATE "acordo_parcela" n
      SET "proposta_id_int" = m.new_id
      FROM _proposta_id_map m
      WHERE n."proposta_id"::text = m.old_id;
    ALTER TABLE "acordo_parcela" DROP COLUMN "proposta_id";
    ALTER TABLE "acordo_parcela" RENAME COLUMN "proposta_id_int" TO "proposta_id";
    ALTER TABLE "acordo_parcela"
      ADD CONSTRAINT "acordo_parcela_proposta_id_fkey"
      FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF to_regclass('public.acordo_pagamento') IS NOT NULL THEN
    ALTER TABLE "acordo_pagamento" ADD COLUMN "proposta_id_int" INTEGER;
    UPDATE "acordo_pagamento" n
      SET "proposta_id_int" = m.new_id
      FROM _proposta_id_map m
      WHERE n."proposta_id"::text = m.old_id;
    ALTER TABLE "acordo_pagamento" DROP COLUMN "proposta_id";
    ALTER TABLE "acordo_pagamento" RENAME COLUMN "proposta_id_int" TO "proposta_id";
    ALTER TABLE "acordo_pagamento"
      ADD CONSTRAINT "acordo_pagamento_proposta_id_fkey"
      FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF to_regclass('public.quitacao_debito') IS NOT NULL THEN
    ALTER TABLE "quitacao_debito" ADD COLUMN "proposta_id_int" INTEGER;
    UPDATE "quitacao_debito" n
      SET "proposta_id_int" = m.new_id
      FROM _proposta_id_map m
      WHERE n."proposta_id" IS NOT NULL AND n."proposta_id"::text = m.old_id;
    ALTER TABLE "quitacao_debito" DROP COLUMN "proposta_id";
    ALTER TABLE "quitacao_debito" RENAME COLUMN "proposta_id_int" TO "proposta_id";
    ALTER TABLE "quitacao_debito"
      ADD CONSTRAINT "quitacao_debito_proposta_id_fkey"
      FOREIGN KEY ("proposta_id") REFERENCES "proposta_negociacao"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  PERFORM setval(
    pg_get_serial_sequence('proposta_negociacao', 'id'),
    GREATEST((SELECT COALESCE(MAX(id), 1) FROM "proposta_negociacao"), 1),
    true
  );
END $$;
