ALTER TABLE "negotiation_proposal"
ADD COLUMN IF NOT EXISTS "valor_entrada" DECIMAL(12, 2) NOT NULL DEFAULT 0;