-- Moradas do Parque II: nomes com Central/Hyde Park, bloco da unidade e vínculos duplicados (contatos × inadimplência).
-- Executar em transação; revisar com SELECT antes do COMMIT se rodar manualmente.

BEGIN;

UPDATE responsavel r
SET
  nome = regexp_replace(trim(r.nome), '^(Central Park|Hyde Park)\s+', '', 'i'),
  observacoes = concat_ws(
    E'\n',
    nullif(trim(r.observacoes), ''),
    '[2026-12-23] Nome ajustado: removido rótulo Central/Hyde Park (importação).'
  )
WHERE r.nome ~* '^(Central Park|Hyde Park)\s+';

UPDATE unidade u
SET bloco = v.bloco
FROM condominio c,
  (
    VALUES
      ('0502', 'Central Park'),
      ('0803', 'Central Park'),
      ('0903', 'Central Park'),
      ('1002', 'Central Park'),
      ('0701', 'Hyde Park'),
      ('0703', 'Hyde Park'),
      ('0802', 'Hyde Park'),
      ('1101', 'Hyde Park'),
      ('1104', 'Hyde Park'),
      ('1202', 'Hyde Park')
  ) AS v(identificacao, bloco)
WHERE u.condominio_id = c.id
  AND c.nome ILIKE '%MORADAS DO PARQUE%'
  AND u.identificacao = v.identificacao;

DELETE FROM unidade_responsavel ur
USING unidade u, condominio c, responsavel r
WHERE ur.unidade_id = u.id
  AND u.condominio_id = c.id
  AND ur.responsavel_id = r.id
  AND c.nome ILIKE '%MORADAS DO PARQUE%'
  AND ur.tipo_vinculo = 'Proprietario'
  AND u.identificacao IN (
    '0502', '0803', '0903', '1002', '0701', '0703', '0802', '1101', '1104', '1202'
  )
  AND r.cpf_cnpj NOT LIKE 'IMPORT-%';

UPDATE unidade_responsavel ur
SET principal = true
FROM unidade u, condominio c, responsavel r
WHERE ur.unidade_id = u.id
  AND ur.responsavel_id = r.id
  AND u.condominio_id = c.id
  AND c.nome ILIKE '%MORADAS DO PARQUE%'
  AND ur.tipo_vinculo = 'Proprietario'
  AND u.identificacao IN (
    '0502', '0803', '0903', '1002', '0701', '0703', '0802', '1101', '1104', '1202'
  )
  AND r.cpf_cnpj LIKE 'IMPORT-%';

UPDATE whatsapp_disparo_item wdi
SET
  nome_titular = canon.nome,
  rotulo_unidade = CASE
    WHEN canon.bloco IS NOT NULL AND trim(canon.bloco) <> '' AND trim(canon.bloco) <> '—'
      THEN trim(canon.identificacao) || ' - ' || trim(canon.bloco)
    ELSE trim(canon.identificacao)
  END
FROM (
  SELECT u.id AS unidade_id, r.nome, u.bloco, u.identificacao
  FROM unidade u
  JOIN condominio c ON c.id = u.condominio_id
  JOIN unidade_responsavel ur ON ur.unidade_id = u.id
  JOIN responsavel r ON r.id = ur.responsavel_id
  WHERE c.nome ILIKE '%MORADAS DO PARQUE%'
    AND ur.tipo_vinculo = 'Proprietario'
    AND ur.principal = true
) AS canon
WHERE wdi.unidade_id = canon.unidade_id;

COMMIT;