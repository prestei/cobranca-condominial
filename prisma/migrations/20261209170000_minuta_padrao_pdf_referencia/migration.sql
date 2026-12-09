-- Recarrega o PDF padrão a partir de data/minutas/termo-acordo-modelo-referencia.pdf na primeira abertura
UPDATE "agreement_minuta_template"
SET "template_pdf" = NULL,
    "conteudo_html" = '<!-- pdf -->'
WHERE "padrao" = true;