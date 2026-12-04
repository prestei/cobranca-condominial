-- Valor total emitido por mês (YYYY-MM), denominador do % de inadimplência (valor).
ALTER TABLE "condominium"
  ADD COLUMN IF NOT EXISTS "issued_amounts_json" TEXT;

COMMENT ON COLUMN "condominium"."issued_amounts_json" IS 'JSON { "YYYY-MM": "150000.00" } — valor total emitido no mês; denominador do % de inadimplência (valor).';
