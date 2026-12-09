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
            'seed-minuta-padrao-termo-extrajudicial',
            'Termo de acordo extrajudicial (padrão)',
            'termo_acordo_extrajudicial',
            '<h1>TERMO DE ACORDO EXTRAJUDICIAL E CONFISSÃO DE DÍVIDA</h1><p><strong>CREDOR:</strong> [CREDOR_NOME], inscrito no CNPJ n.º [CREDOR_CNPJ], com sede em [CREDOR_ENDERECO].</p><p><strong>CONDÔMINO(A) DEVEDOR(A):</strong> [DEVEDOR_NOME], inscrito(a) no CPF/CNPJ sob o n.º [DEVEDOR_DOCUMENTO], residente e domiciliado(a) em [DEVEDOR_ENDERECO].</p><p><strong>UNIDADE:</strong> [UNIDADE] – [CREDOR_NOME]</p><p>As partes identificadas ajustam, na melhor forma de direito, transação extrajudicial regida pelas cláusulas abaixo.</p><p><strong>CLÁUSULA 1ª</strong> – O(A) DEVEDOR(A) reconhece a dívida no valor de [VALOR_NEGOCIADO] ([VALOR_NEGOCIADO_EXTENSO]), conforme composição em [COMPOSICAO_DEBITOS], nos termos da convenção e regimento do condomínio.</p><p><strong>Parágrafo único.</strong> Compromete-se a pagar entrada de [VALOR_ENTRADA] e saldo em [QTD_PARCELAS] parcela(s) de [VALOR_PARCELA], com primeiro vencimento em [PRIMEIRO_VENCIMENTO].</p><p><strong>CLÁUSULA 2ª</strong> – A quitação plena ocorrerá com a compensação dos pagamentos acordados.</p><p><strong>CLÁUSULA 3ª</strong> – O inadimplemento implicará vencimento antecipado e encargos previstos na convenção.</p><p>Feira de Santana/BA, [DATA_ATUAL].</p>',
            true,
            NULL,
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP
        );
    END IF;
END $$;