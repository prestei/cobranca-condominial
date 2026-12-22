-- Assinatura eletrônica da minuta via Clicksign (1 PDF, 2 signatários por proposta)
ALTER TABLE "proposta_negociacao"
  ADD COLUMN "minuta_clicksign_envelope_id" VARCHAR(64),
  ADD COLUMN "minuta_clicksign_documento_id" VARCHAR(64),
  ADD COLUMN "minuta_clicksign_signer_devedor_id" VARCHAR(64),
  ADD COLUMN "minuta_clicksign_signer_escritorio_id" VARCHAR(64),
  ADD COLUMN "minuta_clicksign_link_devedor" TEXT,
  ADD COLUMN "minuta_clicksign_link_escritorio" TEXT,
  ADD COLUMN "minuta_clicksign_enviado_em" TIMESTAMP(3);