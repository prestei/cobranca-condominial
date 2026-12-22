CREATE TABLE "relatorio_lancamentos_mensais" (
    "id" SERIAL NOT NULL,
    "gerado_em" TIMESTAMPTZ(6) NOT NULL,
    "chave_arquivo" VARCHAR(512) NOT NULL,
    "quantidade_linhas" INTEGER NOT NULL,
    "envio_email_em" TIMESTAMPTZ(6),
    "destinatarios_email" TEXT,

    CONSTRAINT "relatorio_lancamentos_mensais_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "relatorio_lancamentos_mensais_gerado_em_idx" ON "relatorio_lancamentos_mensais"("gerado_em" DESC);