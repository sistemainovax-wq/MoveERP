import { test, expect } from '@playwright/test';
import { ensureUiLoggedIn, uniqueSuffix, generateCpfDigits } from './utils/session';

test.describe('Beneficiárias - fluxo UI', () => {
  test('deve cadastrar beneficiária via formulário', async ({ page }) => {
    await ensureUiLoggedIn(page);

    await page.click('[data-testid="menu-beneficiarias"]');
    await page.click('[data-testid="cadastrar-beneficiaria"]');

    const nome = `Benef UI ${uniqueSuffix()}`;
    const cpfDigits = generateCpfDigits();

    await page.fill('#nome_completo', nome);
    await page.click('#cpf');
    await page.type('#cpf', cpfDigits);
    await page.fill('#data_nascimento', '1990-01-01');
    await page.click('#contato1');
    await page.type('#contato1', '11999990000');

    await page.click('button[type="submit"]');

    const successAlert = page.locator('[data-testid="success-message"]');
    await expect(successAlert).toContainText(/cadastrada com sucesso/i);

    await page.click('[data-testid="voltar-lista"]');
    await expect(page.locator('[data-testid="beneficiaria-lista"]')).toContainText(nome);
  });
});
