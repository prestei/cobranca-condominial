-- Atendente não acessa o cadastro de modelos em /minutas (minuta na negociação usa negociacoes/atendimentos).

UPDATE "role"
SET "permissao_json" = ("permissao_json"::jsonb - 'minutas')::text
WHERE lower(trim("nome")) = 'atendente';