-- Minutas: referência ao Google Docs; sem binário/HTML no sistema
ALTER TABLE "agreement_minuta_template" ADD COLUMN IF NOT EXISTS "google_document_id" VARCHAR(128);

ALTER TABLE "agreement_minuta_template" DROP COLUMN IF EXISTS "conteudo_html";
ALTER TABLE "agreement_minuta_template" DROP COLUMN IF EXISTS "template_pdf";

ALTER TABLE "negotiation_proposal" DROP COLUMN IF EXISTS "minuta_html";
ALTER TABLE "negotiation_proposal" DROP COLUMN IF EXISTS "minuta_pdf";