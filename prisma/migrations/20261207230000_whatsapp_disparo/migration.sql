-- Disparo automático WhatsApp (integração assistente).

CREATE TABLE IF NOT EXISTS whatsapp_disparo_lote (
  id SERIAL PRIMARY KEY,
  status VARCHAR(32) NOT NULL,
  gerado_em TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  aprovado_por_usuario_id INT,
  aprovado_em TIMESTAMPTZ(6),
  CONSTRAINT whatsapp_disparo_lote_aprovado_por_fkey
    FOREIGN KEY (aprovado_por_usuario_id) REFERENCES "user"(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS whatsapp_disparo_item (
  id SERIAL PRIMARY KEY,
  lote_id INT NOT NULL,
  unidade_id INT NOT NULL,
  debito_id INT NOT NULL,
  telefone VARCHAR(32) NOT NULL,
  incluido BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(32) NOT NULL,
  chave_idempotencia VARCHAR(255) NOT NULL UNIQUE,
  erro TEXT,
  enviado_em TIMESTAMPTZ(6),
  payload_resposta JSONB,
  nome_titular VARCHAR(255),
  nome_condominio VARCHAR(255),
  rotulo_unidade VARCHAR(64),
  dias_atraso INT,
  referencia_debito VARCHAR(64),
  variaveis_template JSONB,
  CONSTRAINT whatsapp_disparo_item_lote_fkey
    FOREIGN KEY (lote_id) REFERENCES whatsapp_disparo_lote(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS whatsapp_disparo_item_lote_id_idx ON whatsapp_disparo_item(lote_id);

-- Administrador: permissão para fila de disparos WhatsApp.
UPDATE "role"
SET "permissao_json" = ("permissao_json"::jsonb || '{"disparos_whatsapp":{"ler":true,"editar":true}}'::jsonb)::text
WHERE lower(trim("nome")) = 'administrador';