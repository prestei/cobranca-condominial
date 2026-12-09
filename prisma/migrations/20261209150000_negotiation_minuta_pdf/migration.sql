ALTER TABLE "negotiation_proposal" ADD COLUMN IF NOT EXISTS "minuta_pdf" BYTEA;

-- Normaliza ID da minuta padrão de fábrica (instalações que rodaram seed legado)
UPDATE "agreement_minuta_template"
SET
  "id" = 'c3d4e5f6-7a8b-4c9d-8e1f-2a3b4c5d6e7f',
  "titulo" = 'Termo de acordo extrajudicial e confissão de dívida',
  "conteudo_html" = '<!-- pdf: layout fixo em gerar-pdf-termo-acordo.ts -->',
  "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = 'seed-minuta-padrao-termo-extrajudicial';