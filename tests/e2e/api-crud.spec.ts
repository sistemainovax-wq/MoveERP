import { test, expect } from '@playwright/test';
import { createAuthenticatedApiContext, uniqueSuffix, generateCpfDigits } from './utils/session';

test.describe('CRUD via API', () => {
  test.describe.configure({ mode: 'serial' });
  let csrfToken: string;
  let api: Awaited<ReturnType<typeof createAuthenticatedApiContext>>['context'];
  let dispose: (() => Promise<void>) | undefined;

  test.beforeAll(async ({ playwright }) => {
    const auth = await createAuthenticatedApiContext(playwright);
    csrfToken = auth.csrfToken;
    api = auth.context;
    dispose = auth.dispose;
  });

  test.afterAll(async () => {
    if (dispose) {
      await dispose();
    }
  });

  const jsonHeaders = () => ({
    'Content-Type': 'application/json',
    'X-CSRF-Token': csrfToken,
  });

  test('Beneficiárias CRUD', async () => {
    const cpf = generateCpfDigits();
    const payload = {
      nome_completo: `E2E Benef ${uniqueSuffix()}`,
      cpf,
      data_nascimento: '1990-05-10',
      telefone: '11999999999',
      email: `benef-${uniqueSuffix()}@example.com`,
    };

    const createResponse = await api.post('beneficiarias', {
      headers: jsonHeaders(),
      data: payload,
    });
    expect(createResponse.status()).toBe(201);
    const created = await createResponse.json();
    const id = created.data.id;

    const updateResponse = await api.put(`beneficiarias/${id}`, {
      headers: jsonHeaders(),
      data: { telefone: '11888888888' },
    });
    expect(updateResponse.status()).toBe(200);

    const archiveResponse = await api.patch(`beneficiarias/${id}/arquivar`, {
      headers: jsonHeaders(),
      data: {},
    });
    expect(archiveResponse.status()).toBe(200);

    const getResponse = await api.get(`beneficiarias/${id}`);
    expect(getResponse.status()).toBe(200);
    const data = await getResponse.json();
    expect(data.data.status).toBe('INATIVO');
  });

  test('Oficinas CRUD', async () => {
    const payload = {
      nome: `Oficina E2E ${uniqueSuffix()}`,
      data_inicio: '2025-01-15',
      horario_inicio: '09:00',
      horario_fim: '10:30',
      vagas_total: 12,
    };

    const create = await api.post('oficinas', {
      headers: jsonHeaders(),
      data: payload,
    });
    expect(create.status()).toBe(201);
    const { data: oficina } = await create.json();
    const id = oficina.id;

    const update = await api.put(`oficinas/${id}`, {
      headers: jsonHeaders(),
      data: { status: 'em_andamento', local: 'Sala Teste' },
    });
    expect(update.status()).toBe(200);

    const list = await api.get('oficinas');
    expect(list.status()).toBe(200);
    const listJson = await list.json();
    expect(Array.isArray(listJson.data.data)).toBeTruthy();

    const remove = await api.delete(`oficinas/${id}`, {
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(remove.status()).toBe(200);
  });

  test('Projetos CRUD', async () => {
    const payload = {
      nome: `Projeto E2E ${uniqueSuffix()}`,
      descricao: 'Projeto automatizado',
      data_inicio: '2024-02-01',
      status: 'planejamento',
      orcamento: 10000,
    };

    const create = await api.post('projetos', {
      headers: jsonHeaders(),
      data: payload,
    });
    expect(create.status()).toBe(201);
    const { data: projeto } = await create.json();
    const id = projeto.id;

    const update = await api.put(`projetos/${id}`, {
      headers: jsonHeaders(),
      data: { status: 'em_andamento', local_execucao: 'Sede Central' },
    });
    expect(update.status()).toBe(200);

    const remove = await api.delete(`projetos/${id}`, {
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(remove.status()).toBe(200);
  });

  test('Feed CRUD', async () => {
    const create = await api.post('feed', {
      headers: jsonHeaders(),
      data: {
        tipo: 'anuncio',
        titulo: `Post ${uniqueSuffix()}`,
        conteudo: 'Conteúdo gerado automaticamente',
      },
    });
    expect(create.status()).toBe(201);
    const { data: post } = await create.json();
    const id = post.id;

    const update = await api.put(`feed/${id}`, {
      headers: jsonHeaders(),
      data: { titulo: `Post atualizado ${uniqueSuffix()}` },
    });
    expect(update.status()).toBe(200);

    const remove = await api.delete(`feed/${id}`, {
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(remove.status()).toBe(200);
  });
});
