-- Bancos criados pelas migrations 202611* (pré-squash) não tinham issued_amounts_json.

ALTER TABLE "condominium" ADD COLUMN IF NOT EXISTS "issued_amounts_json" TEXT;