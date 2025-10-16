import { test, expect } from '@playwright/test';
import {
  ensureUiLoggedIn,
  uniqueSuffix,
  createAuthenticatedApiContext,
} from './utils/session';

test.describe('Feed - fluxo UI', () => {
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

  test('deve criar e exibir novo post', async ({ page }) => {
    await ensureUiLoggedIn(page);

    await page.click('[data-testid="menu-feed"]');
    await page.getByRole('button', { name: /novo post/i }).click();

    const titulo = `Post UI ${uniqueSuffix()}`;
    const conteudo = 'Conteúdo automatizado pelo Playwright';

    await page.getByPlaceholder('Digite o título...').fill(titulo);
    await page.getByPlaceholder('Digite o conteúdo...').fill(conteudo);
    const dialog = page.getByRole('dialog', { name: /Criar Novo Post/i });
    await page.getByRole('button', { name: /^publicar$/i }).click();

    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: titulo })).toBeVisible({ timeout: 10_000 });

    // Cleanup: remover post recém-criado via API
    const list = await apiContext.get('/feed?page=1&limit=20');
    if (list.ok()) {
      const payload = await list.json();
      const post = payload?.data?.data?.find((item: any) => item.titulo === titulo);
      if (post?.id) {
        await apiContext.delete(`/feed/${post.id}`, {
          headers: { 'X-CSRF-Token': csrfToken },
        });
      }
    }
  });
});
