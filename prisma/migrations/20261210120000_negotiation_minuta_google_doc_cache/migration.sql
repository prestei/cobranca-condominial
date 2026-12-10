ALTER TABLE "negotiation_proposal"
  ADD COLUMN IF NOT EXISTS "minuta_google_document_id" VARCHAR(128),
  ADD COLUMN IF NOT EXISTS "minuta_google_document_em" TIMESTAMP(3);