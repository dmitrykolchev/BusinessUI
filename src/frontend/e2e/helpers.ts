import { expect, type Page } from '@playwright/test';

/** Logs in as the demo editor account (no 2FA) and waits for the shell. */
export async function loginAsEditor(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#auth-email')).toBeVisible();
  await page.locator('#auth-email').fill('e.smirnova@projectflow.dev');
  await page.locator('#auth-password').fill('demo1234');
  await page.locator('.auth-form button[type="submit"]').click();
  await expect(page.getByRole('button', { name: /Дашборд|Dashboard/ }).first()).toBeVisible({ timeout: 15_000 });
}

/** Collects console errors and page errors for later assertion. */
export function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  return errors;
}
