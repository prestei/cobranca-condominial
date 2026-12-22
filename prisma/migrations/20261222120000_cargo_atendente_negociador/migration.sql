-- Renomeia o cargo de fábrica «Atendente» para «Negociador».
UPDATE "cargo"
SET
  "nome" = 'Negociador',
  "descricao" = 'Negocia cobranças na carteira e acompanha retornos.'
WHERE "nome" = 'Atendente';