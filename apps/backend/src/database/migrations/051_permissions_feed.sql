-- Permissões do feed
INSERT INTO permissions (name, description) VALUES
  ('feed.ler', 'Visualizar o feed e estatísticas'),
  ('feed.criar', 'Criar e publicar posts no feed'),
  ('feed.interagir', 'Interagir com o feed (curtir, comentar)'),
  ('feed.moderar', 'Editar ou remover posts e comentários')
ON CONFLICT DO NOTHING;

-- Admin recebe tudo
INSERT INTO role_permissions (role, permission)
SELECT 'admin', name FROM permissions WHERE name LIKE 'feed.%'
ON CONFLICT DO NOTHING;

-- Gestor: leitura, criação e interação
INSERT INTO role_permissions (role, permission)
SELECT 'gestor', name FROM permissions WHERE name IN ('feed.ler','feed.criar','feed.interagir','feed.moderar')
ON CONFLICT DO NOTHING;

-- Profissional: leitura e interação
INSERT INTO role_permissions (role, permission)
SELECT 'profissional', name FROM permissions WHERE name IN ('feed.ler','feed.interagir')
ON CONFLICT DO NOTHING;

-- Operador: somente leitura
INSERT INTO role_permissions (role, permission)
VALUES ('operador', 'feed.ler')
ON CONFLICT DO NOTHING;
