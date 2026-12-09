-- Permissões do módulo Minutas nos cargos padrão (mescla JSON).

UPDATE "role"
SET "permissao_json" = (
  "permissao_json"::jsonb
  || '{"minutas":{"ler":true,"criar":true,"editar":true,"excluir":true}}'::jsonb
)::text
WHERE lower(trim("nome")) = 'administrador';

UPDATE "role"
SET "permissao_json" = (
  "permissao_json"::jsonb || '{"minutas":{"ler":true,"editar":true}}'::jsonb
)::text
WHERE lower(trim("nome")) = 'advogado';

UPDATE "role"
SET "permissao_json" = ("permissao_json"::jsonb || '{"minutas":{"ler":true}}'::jsonb)::text
WHERE lower(trim("nome")) = 'atendente';