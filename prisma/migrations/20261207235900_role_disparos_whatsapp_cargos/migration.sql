-- Permissão explícita no cargo (sem atalho em código).
-- Mescla disparos_whatsapp em cargos padrão que operam cobrança/importações.

UPDATE "role"
SET "permissao_json" = ("permissao_json"::jsonb || '{"disparos_whatsapp":{"ler":true,"editar":true}}'::jsonb)::text
WHERE lower(trim("nome")) IN ('administrador', 'atendente');