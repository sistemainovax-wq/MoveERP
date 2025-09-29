-- Permissões de participações
INSERT INTO permissions (name, description) VALUES
  ('participacoes.ler', 'Visualizar participações'),
  ('participacoes.criar', 'Criar novas participações'),
  ('participacoes.editar', 'Atualizar participações existentes'),
  ('participacoes.excluir', 'Remover participações')
ON CONFLICT DO NOTHING;

-- Admin: acesso total
INSERT INTO role_permissions (role, permission)
SELECT 'admin', name FROM permissions WHERE name LIKE 'participacoes.%'
ON CONFLICT DO NOTHING;

-- Gestor: CRUD completo
INSERT INTO role_permissions (role, permission)
SELECT 'gestor', name FROM permissions WHERE name LIKE 'participacoes.%'
ON CONFLICT DO NOTHING;

-- Profissional: leitura
INSERT INTO role_permissions (role, permission)
VALUES ('profissional', 'participacoes.ler')
ON CONFLICT DO NOTHING;

-- Operador: leitura
INSERT INTO role_permissions (role, permission)
VALUES ('operador', 'participacoes.ler')
ON CONFLICT DO NOTHING;
