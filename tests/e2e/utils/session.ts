import type { Playwright, APIRequestContext } from '@playwright/test';
import { Page, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const TEST_EMAIL = process.env.E2E_TEST_EMAIL || 'e2e@assist.local';
const TEST_PASSWORD = process.env.E2E_TEST_PASSWORD || 'e2e_password';

const API_BASE_URL = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3000/api';
const NORMALIZED_API_BASE_URL = API_BASE_URL.endsWith('/') ? API_BASE_URL : `${API_BASE_URL}/`;

export const uniqueSuffix = () => randomUUID().replace(/-/g, '').slice(0, 8);

export function generateCpfDigits(): string {
  const randomDigits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 9));

  const calcDigit = (digits: number[]) => {
    const sum = digits.reduce((acc, digit, index) => acc + digit * (digits.length + 1 - index), 0);
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const firstCheck = calcDigit(randomDigits);
  const secondCheck = calcDigit([...randomDigits, firstCheck]);
  return [...randomDigits, firstCheck, secondCheck].join('');
}

export function formatCpfMasked(digits: string): string {
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

export async function ensureUiLoggedIn(page: Page) {
  const userIndicator = page.locator('[data-testid="user-menu"], [data-testid="dashboard-welcome"]');
  if (await userIndicator.isVisible().catch(() => false)) {
    return;
  }

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  const alreadyInForm = await page.locator('input[name="email"]').isVisible().catch(() => false);
  if (!alreadyInForm) {
    const loginTrigger = page.locator('[data-testid="login-button"]');
    if (await loginTrigger.isVisible().catch(() => false)) {
      await loginTrigger.click();
    } else {
      await page.getByRole('button', { name: /entrar|login/i }).click();
    }
  }

  await page.fill('input[name="email"]', TEST_EMAIL);
  await page.fill('input[name="password"]', TEST_PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/.*dashboard/);
}

type ApiContextSource = Playwright | APIRequestContext;

const isPlaywright = (value: ApiContextSource): value is Playwright => {
  return typeof (value as Playwright)?.request?.newContext === 'function';
};

export async function createAuthenticatedApiContext(source: ApiContextSource) {
  const usingPlaywright = isPlaywright(source);
  const context = usingPlaywright
    ? await source.request.newContext({ baseURL: NORMALIZED_API_BASE_URL })
    : source;

  const csrfResponse = await context.get('csrf-token');
  const { csrfToken } = await csrfResponse.json();

  const deviceId = `playwright-${uniqueSuffix()}`;
  const loginResponse = await context.post('auth/login', {
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    data: {
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      deviceId,
    },
  });

  if (!loginResponse.ok()) {
    throw new Error(`Falha ao autenticar via API (${loginResponse.status()})`);
  }

  return {
    context,
    csrfToken,
    dispose: async () => {
      if (usingPlaywright) {
        await context.dispose();
      }
    }
  };
}
