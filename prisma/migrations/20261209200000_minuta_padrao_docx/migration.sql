-- Modelo padrão passa a ser .docx (data/minutas/termo-acordo-modelo-referencia.docx carregado na primeira abertura).

UPDATE "agreement_minuta_template"
SET "conteudo_html" = '<!-- docx -->'
WHERE "padrao" = true;