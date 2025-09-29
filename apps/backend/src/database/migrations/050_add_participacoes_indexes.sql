-- Índices para otimizar filtros em participações
CREATE INDEX IF NOT EXISTS idx_participacoes_beneficiaria_ativo
  ON participacoes (beneficiaria_id, ativo);

CREATE INDEX IF NOT EXISTS idx_participacoes_projeto_ativo_status
  ON participacoes (projeto_id, ativo, status);

CREATE INDEX IF NOT EXISTS idx_participacoes_status_data
  ON participacoes (status, data_inscricao);

CREATE INDEX IF NOT EXISTS idx_participacoes_beneficiaria_projeto_status
  ON participacoes (beneficiaria_id, projeto_id, ativo, status, data_inscricao DESC);
