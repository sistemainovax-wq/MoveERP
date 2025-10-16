import { test, expect } from '@playwright/test';
import {
  ensureUiLoggedIn,
  uniqueSuffix,
  createAuthenticatedApiContext,
} from './utils/session';

test.describe('Oficinas - fluxo UI', () => {
  let csrfToken: string;
  let apiContext: Awaited<ReturnType<typeof createAuthenticatedApiContext>>['context'];
  let dispose: (() => Promise<void>) | undefined;

  test.beforeAll(async ({ playwright }) => {
    const auth = await createAuthenticatedApiContext(playwright);
    csrfToken = auth.csrfToken;
    apiContext = auth.context;
    dispose = auth.dispose;
  });

  test.afterAll(async () => {
    if (dispose) {
      await dispose();
    }
  });

  test('deve criar oficina via modal', async ({ page }) => {
    await ensureUiLoggedIn(page);

    await page.click('[data-testid="menu-oficinas"]');
    await page.getByRole('button', { name: /nova oficina/i }).click();

    const nome = `Oficina UI ${uniqueSuffix()}`;
    await page.fill('#nome', nome);
    await page.fill('#data_inicio', '2025-01-15');
    await page.fill('#horario_inicio', '09:00');
    await page.fill('#horario_fim', '11:00');
    await page.fill('#vagas_total', '15');

    await page.getByRole('button', { name: /criar oficina/i }).click();
    await expect(page.getByText(/oficina criada com sucesso/i)).toBeVisible();
    await expect(page.getByRole('heading', { name })).toBeVisible();

    // Cleanup via API
    const list = await apiContext.get('/oficinas');
    if (list.ok()) {
      const payload = await list.json();
      const created = payload?.data?.data?.find((oficina: any) => oficina.nome === nome);
      if (created?.id) {
        await apiContext.delete(`/oficinas/${created.id}`, {
          headers: { 'X-CSRF-Token': csrfToken },
        });
      }
    }
  });
});
