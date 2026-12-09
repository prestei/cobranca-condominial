-- Disparo automático de cobrança por WhatsApp: flag por condomínio.

ALTER TABLE condominium
  ADD COLUMN IF NOT EXISTS disparo_whatsapp_ativo BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN condominium.disparo_whatsapp_ativo IS
  'Condomínio incluído na fila de disparo automático de cobrança por WhatsApp.';

-- Migra seleção legada em app_setting.disparo_whatsapp.condominiosAtivos.
UPDATE condominium c
SET disparo_whatsapp_ativo = true
FROM app_setting s,
LATERAL jsonb_array_elements_text(
  CASE
    WHEN jsonb_typeof(s.valor->'condominiosAtivos') = 'array' THEN s.valor->'condominiosAtivos'
    ELSE '[]'::jsonb
  END
) AS elem(id_txt)
WHERE s.chave = 'disparo_whatsapp'
  AND c.id = elem.id_txt::int;