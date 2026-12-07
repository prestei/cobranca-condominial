-- Advogado: acompanhar e intervir na cobrança dos condomínios vinculados (atendimentos + solicitar jurídico direto).
UPDATE "role"
SET "permissao_json" = '{"dashboard":{"ler":true},"atendimentos":{"ler":true,"criar":true,"editar":true},"debitos":{"ler":true},"juridico":{"ler":true,"criar":true,"editar":true},"negociacoes":{"ler":true,"criar":true,"editar":true,"confirmar":true,"recusar":true,"cancelar":true},"condominios":{"ler":true},"unidades":{"ler":true},"relatorios":{"ler":true,"exportar":true}}'
WHERE lower(trim("nome")) = 'advogado';