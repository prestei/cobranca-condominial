-- Confirmar acordo: concede negociacoes.confirmar ao cargo Atendente.
-- Recusar e cancelar permanecem só em Administrador e Advogado (fábrica).
-- Fonte da alteração em ambiente com banco: esta migration em role.permissao_json.
-- Seed em src/server/services/permissions/seeds.ts alinha bootstrap e "Restaurar padrão".

UPDATE role
SET permissao_json = jsonb_set(
  COALESCE(NULLIF(trim(permissao_json), ''), '{}')::jsonb,
  '{negociacoes,confirmar}',
  'true'::jsonb,
  true
)::text
WHERE lower(trim(nome)) = 'atendente';
