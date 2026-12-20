-- Histórico imutável de tentativas de disparo (não é sobrescrito pela sincronização da fila).

CREATE TABLE "whatsapp_disparo_envio_registro" (
    "id" SERIAL NOT NULL,
    "chave_idempotencia" VARCHAR(255),
    "item_id" INTEGER,
    "lote_id" INTEGER NOT NULL,
    "unidade_id" INTEGER NOT NULL,
    "debito_id" INTEGER NOT NULL,
    "telefone" VARCHAR(32) NOT NULL,
    "situacao" VARCHAR(32) NOT NULL,
    "erro" TEXT,
    "registrado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nome_titular" VARCHAR(255),
    "nome_condominio" VARCHAR(255),
    "rotulo_unidade" VARCHAR(64),
    "dias_atraso" INTEGER,
    "referencia_debito" VARCHAR(64),

    CONSTRAINT "whatsapp_disparo_envio_registro_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "whatsapp_disparo_envio_registro_registrado_em_idx"
    ON "whatsapp_disparo_envio_registro"("registrado_em" DESC);