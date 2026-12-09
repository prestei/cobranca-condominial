-- Minutas de acordo: modelos e HTML por proposta
ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "minuta_html" TEXT;

CREATE TABLE IF NOT EXISTS "agreement_minuta_template" (
    "id" VARCHAR(64) NOT NULL,
    "titulo" VARCHAR(255) NOT NULL,
    "tipo" VARCHAR(64) NOT NULL,
    "conteudo_html" TEXT NOT NULL,
    "padrao" BOOLEAN NOT NULL DEFAULT false,
    "condominios_json" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criado_por_id" INTEGER,

    CONSTRAINT "agreement_minuta_template_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "agreement_minuta_template_one_default_idx"
    ON "agreement_minuta_template" ("padrao")
    WHERE "padrao" = true;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "agreement_minuta_template" WHERE "padrao" = true
    ) THEN
        INSERT INTO "agreement_minuta_template" (
            "id",
            "titulo",
            "tipo",
            "conteudo_html",
            "padrao",
            "condominios_json",
            "criado_em",
            "atualizado_em"
        ) VALUES (
            'c3d4e5f6-7a8b-4c9d-8e1f-2a3b4c5d6e7f',
            'Termo de acordo extrajudicial e confissão de dívida',
            'termo_acordo_extrajudicial',
            '<!-- pdf: layout fixo em gerar-pdf-termo-acordo.ts -->',
            true,
            NULL,
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP
        );
    END IF;
END $$;