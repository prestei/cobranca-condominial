-- Etapas do acordo (pipeline) em negotiation_proposal — ausentes em bancos legados (pré-squash).

ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "documents_sent_at" TIMESTAMP(3);
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "documents_sent_by_id" INTEGER;
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "confirmation_at" TIMESTAMP(3);
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "confirmation_by_id" INTEGER;
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "condo_boletos_sent_at" TIMESTAMP(3);
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "condo_boletos_sent_by_id" INTEGER;
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "forwarded_at" TIMESTAMP(3);
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "forwarded_by_id" INTEGER;
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "homologated_at" TIMESTAMP(3);
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "homologated_by_id" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'negotiation_proposal_documents_sent_by_id_fkey'
  ) THEN
    ALTER TABLE "negotiation_proposal"
      ADD CONSTRAINT "negotiation_proposal_documents_sent_by_id_fkey"
      FOREIGN KEY ("documents_sent_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'negotiation_proposal_confirmation_by_id_fkey'
  ) THEN
    ALTER TABLE "negotiation_proposal"
      ADD CONSTRAINT "negotiation_proposal_confirmation_by_id_fkey"
      FOREIGN KEY ("confirmation_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'negotiation_proposal_condo_boletos_sent_by_id_fkey'
  ) THEN
    ALTER TABLE "negotiation_proposal"
      ADD CONSTRAINT "negotiation_proposal_condo_boletos_sent_by_id_fkey"
      FOREIGN KEY ("condo_boletos_sent_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'negotiation_proposal_forwarded_by_id_fkey'
  ) THEN
    ALTER TABLE "negotiation_proposal"
      ADD CONSTRAINT "negotiation_proposal_forwarded_by_id_fkey"
      FOREIGN KEY ("forwarded_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'negotiation_proposal_homologated_by_id_fkey'
  ) THEN
    ALTER TABLE "negotiation_proposal"
      ADD CONSTRAINT "negotiation_proposal_homologated_by_id_fkey"
      FOREIGN KEY ("homologated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;