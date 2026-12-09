-- Atualiza minuta padrão (termo de acordo do escritório)
UPDATE "agreement_minuta_template"
SET
  "titulo" = 'Termo de acordo extrajudicial e confissão de dívida',
  "conteudo_html" = $HTML$<!-- pdf: termo gerado por pdfmake (gerar-pdf-termo-acordo.ts) -->$HTML$,
  "atualizado_em" = CURRENT_TIMESTAMP
WHERE "id" = 'seed-minuta-padrao-termo-extrajudicial';
