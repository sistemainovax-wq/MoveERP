import { test, expect } from '@playwright/test';
import { uniqueSuffix } from './utils/session';

const TEST_EMAIL = process.env.E2E_TEST_EMAIL || 'e2e@assist.local';
const TEST_PASSWORD = process.env.E2E_TEST_PASSWORD || 'e2e_password';

test.describe('Autenticação', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('deve rejeitar login com credenciais inválidas', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /entrar|login/i }).click();
    await page.fill('input[name="email"]', `wrong-${uniqueSuffix()}@example.com`);
    await page.fill('input[name="password"]', 'senha-invalida');
    await page.click('button[type="submit"]');
    const alert = page.locator('[data-testid="error-message"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/(credenciais inválidas|senha incorret)/i);
  });

  test('deve autenticar o usuário administrador', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /entrar|login/i }).click();
    await page.fill('input[name="email"]', TEST_EMAIL);
    await page.fill('input[name="password"]', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.locator('[data-testid="sidebar"]')).toBeVisible();
  });
});

