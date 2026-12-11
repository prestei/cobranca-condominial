-- Idempotente: funciona antes ou depois do rename condominium → condominio.
DO $$
BEGIN
  IF to_regclass('public.condominio') IS NOT NULL THEN
    ALTER TABLE "condominio" ADD COLUMN IF NOT EXISTS "disparo_whatsapp_connection_id" VARCHAR(64);
  ELSIF to_regclass('public.condominium') IS NOT NULL THEN
    ALTER TABLE "condominium" ADD COLUMN IF NOT EXISTS "disparo_whatsapp_connection_id" VARCHAR(64);
  END IF;
END $$;
