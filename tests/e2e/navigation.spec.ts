import { test, expect } from '@playwright/test';
import { ensureUiLoggedIn } from './utils/session';

test.describe('Navegação principal', () => {
  test.beforeEach(async ({ page }) => {
    await ensureUiLoggedIn(page);
  });

  const sidebarItems: Array<{ testId?: string; label: RegExp }> = [
    { testId: 'menu-dashboard', label: /dashboard/i },
    { testId: 'menu-beneficiarias', label: /beneficiár/i },
    { label: /novo cadastro/i },
    { label: /oficinas/i },
    { label: /projetos/i },
    { label: /feed/i },
    { label: /chat interno/i },
    { label: /formulários/i },
    { label: /relatórios/i },
    { label: /analytics/i },
    { label: /configurações/i },
  ];

  test('sidebar deve listar os módulos', async ({ page }) => {
    const sidebar = page.locator('[data-testid="mobile-navigation"]');
    await expect(sidebar).toBeVisible();

    for (const item of sidebarItems) {
      if (item.testId) {
        await expect(page.locator(`[data-testid="${item.testId}"]`)).toBeVisible();
      } else {
        await expect(sidebar.getByRole('link', { name: item.label })).toBeVisible();
      }
    }
  });

  test('deve navegar pelos módulos principais', async ({ page }) => {
  const navigationChecks: Array<{ locator: string; fallback: RegExp; heading: RegExp }> = [
      { locator: '[data-testid="menu-dashboard"]', fallback: /dashboard/i, heading: /dashboard/i },
      { locator: '[data-testid="menu-beneficiarias"]', fallback: /beneficiár/i, heading: /beneficiárias/i },
      { locator: '[data-testid="menu-oficinas"]', fallback: /oficinas/i, heading: /oficinas/i },
      { locator: '[data-testid="menu-projetos"]', fallback: /projetos/i, heading: /projetos/i },
      { locator: '[data-testid="menu-feed"]', fallback: /feed/i, heading: /feed de comunicação/i },
      { locator: '[data-testid="menu-relatorios"]', fallback: /relatórios/i, heading: /relatórios/i },
      { locator: '[data-testid="menu-analytics"]', fallback: /analytics/i, heading: /analytics/i },
    ];

    for (const item of navigationChecks) {
      const linkById = page.locator(item.locator);
      if (await linkById.isVisible().catch(() => false)) {
        await linkById.click();
      } else {
        await page.getByRole('link', { name: item.fallback }).click();
      }
      await expect(page.getByRole('heading', { name: item.heading })).toBeVisible();
    }
  });
});
