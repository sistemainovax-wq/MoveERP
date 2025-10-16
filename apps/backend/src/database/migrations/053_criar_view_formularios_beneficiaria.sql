CREATE OR REPLACE VIEW vw_formularios_beneficiaria AS
SELECT
  f.id,
  f.beneficiaria_id,
  f.tipo,
  f.dados::jsonb AS dados,
  f.status,
  f.observacoes,
  f.created_at,
  f.updated_at,
  f.usuario_id AS created_by,
  u.nome AS created_by_name,
  NULL::text AS categoria,
  'formularios'::text AS origem,
  NULL::text AS termo_categoria,
  NULL::text AS versao_texto,
  NULL::text AS decisao,
  NULL::text AS base_legal,
  NULL::text AS evidencia
FROM formularios f
LEFT JOIN usuarios u ON u.id = f.usuario_id

UNION ALL

SELECT
  a.id,
  a.beneficiaria_id,
  'anamnese'::text AS tipo,
  a.dados::jsonb AS dados,
  'completo'::text AS status,
  NULL::text AS observacoes,
  a.created_at,
  a.created_at AS updated_at,
  a.created_by,
  u.nome AS created_by_name,
  'atendimento'::text AS categoria,
  'anamnese_social'::text AS origem,
  NULL::text AS termo_categoria,
  NULL::text AS versao_texto,
  NULL::text AS decisao,
  NULL::text AS base_legal,
  NULL::text AS evidencia
FROM anamnese_social a
LEFT JOIN usuarios u ON u.id = a.created_by

UNION ALL

SELECT
  fe.id,
  fe.beneficiaria_id,
  'ficha_evolucao'::text AS tipo,
  fe.dados::jsonb AS dados,
  'completo'::text AS status,
  NULL::text AS observacoes,
  fe.created_at,
  fe.created_at AS updated_at,
  fe.created_by,
  u.nome AS created_by_name,
  'atendimento'::text AS categoria,
  'ficha_evolucao'::text AS origem,
  NULL::text AS termo_categoria,
  NULL::text AS versao_texto,
  NULL::text AS decisao,
  NULL::text AS base_legal,
  NULL::text AS evidencia
FROM ficha_evolucao fe
LEFT JOIN usuarios u ON u.id = fe.created_by

UNION ALL

SELECT
  tc.id,
  tc.beneficiaria_id,
  'termos_consentimento'::text AS tipo,
  tc.dados::jsonb AS dados,
  tc.decisao::text AS status,
  NULL::text AS observacoes,
  tc.created_at,
  tc.created_at AS updated_at,
  tc.created_by,
  u.nome AS created_by_name,
  'documentos'::text AS categoria,
  'termos_consentimento'::text AS origem,
  tc.tipo AS termo_categoria,
  tc.versao_texto::text,
  tc.decisao::text,
  tc.base_legal::text,
  tc.evidencia::text
FROM termos_consentimento tc
LEFT JOIN usuarios u ON u.id = tc.created_by

UNION ALL

SELECT
  vh.id,
  vh.beneficiaria_id,
  'visao_holistica'::text AS tipo,
  vh.dados::jsonb AS dados,
  'completo'::text AS status,
  NULL::text AS observacoes,
  vh.created_at,
  vh.created_at AS updated_at,
  vh.created_by,
  u.nome AS created_by_name,
  'atendimento'::text AS categoria,
  'visao_holistica'::text AS origem,
  NULL::text AS termo_categoria,
  NULL::text AS versao_texto,
  NULL::text AS decisao,
  NULL::text AS base_legal,
  NULL::text AS evidencia
FROM visao_holistica vh
LEFT JOIN usuarios u ON u.id = vh.created_by;

CREATE INDEX IF NOT EXISTS idx_formularios_beneficiaria_created_at
  ON formularios (beneficiaria_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_anamnese_social_beneficiaria_created_at
  ON anamnese_social (beneficiaria_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ficha_evolucao_beneficiaria_created_at
  ON ficha_evolucao (beneficiaria_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_termos_consentimento_beneficiaria_created_at
  ON termos_consentimento (beneficiaria_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_visao_holistica_beneficiaria_created_at
  ON visao_holistica (beneficiaria_id, created_at DESC);
