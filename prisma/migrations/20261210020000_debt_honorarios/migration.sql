-- Separate column for advocatícios fees from import / administrator reports.
ALTER TABLE "debt" ADD COLUMN IF NOT EXISTS "honorarios" DECIMAL(12, 2);