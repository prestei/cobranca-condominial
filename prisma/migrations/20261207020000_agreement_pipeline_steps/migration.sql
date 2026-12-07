-- Etapas operacionais do acordo após o atendimento (envio, confirmação, boletos, encaminhamento, homologação)

ALTER TABLE negotiation_proposal
  ADD COLUMN IF NOT EXISTS documents_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS documents_sent_by_id INT REFERENCES "user"(id),
  ADD COLUMN IF NOT EXISTS confirmation_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS confirmation_by_id INT REFERENCES "user"(id),
  ADD COLUMN IF NOT EXISTS condo_boletos_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS condo_boletos_sent_by_id INT REFERENCES "user"(id),
  ADD COLUMN IF NOT EXISTS forwarded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS forwarded_by_id INT REFERENCES "user"(id),
  ADD COLUMN IF NOT EXISTS homologated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS homologated_by_id INT REFERENCES "user"(id);
