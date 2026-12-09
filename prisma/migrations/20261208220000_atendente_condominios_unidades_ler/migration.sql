-- Atendente: consultar condomínios e unidades (escopo da carteira vigente nas APIs).

UPDATE "role"
SET "permissao_json" = ("permissao_json"::jsonb || '{"condominios":{"ler":true},"unidades":{"ler":true}}'::jsonb)::text
WHERE lower(trim("nome")) = 'atendente';