import { expect, test } from '@playwright/test';

test('EntityLookup modal: focus trap, Escape close and clean console', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => {
    consoleErrors.push(`pageerror: ${error.message}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(`console.error: ${message.text()}`);
    }
  });

  await page.goto('/');
  await expect(page.locator('#auth-email')).toBeVisible();
  await page.locator('#auth-email').fill('e.smirnova@projectflow.dev');
  await page.locator('#auth-password').fill('demo1234');
  await page.locator('.auth-form button[type="submit"]').click();
  await expect(page.getByRole('button', { name: /Дашборд|Dashboard/ }).first()).toBeVisible({ timeout: 15_000 });

  // e.smirnova has the EMPLOYEE role, which lacks system:devtools:view by default.
  // Grant it in-memory for this isolated browser context so Storybook can be opened via the UI.
  await page.evaluate(async () => {
    const storeUrl = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .find((name) => name.includes('/src/state/store.ts'));
    if (!storeUrl) throw new Error('Loaded store module URL not found');
    const { store } = await import(/* @vite-ignore */ storeUrl);
    const role = store.rbacPolicy.applicationRoles.find((r: { code: string }) => r.code === 'EMPLOYEE');
    if (role && !role.permissions.includes('system:devtools:view')) {
      role.permissions.push('system:devtools:view');
      store.rbacPolicy = { ...store.rbacPolicy };
      (store as unknown as { notify(): void }).notify();
    }
  });

  const storybookNav = page.getByRole('button', { name: 'Storybook', exact: true });
  await expect(storybookNav).toBeVisible({ timeout: 15_000 });
  expect(consoleErrors, 'Console errors after login').toEqual([]);

  await storybookNav.click();
  await expect(page.locator('app-storybook .sb-search-box')).toBeVisible();
  await page.locator('app-storybook .sb-item', { hasText: 'EntityLookup' }).click();
  await expect(page.locator('app-storybook app-entity-lookup').first()).toBeVisible();
  expect(consoleErrors, 'Console errors after opening EntityLookup stories').toEqual([]);

  const lookup = page.locator('app-storybook app-entity-lookup').first();
  await lookup.locator('.browse-btn').click();

  const modal = page.locator(
    'app-modal-portal .portal-layer[data-kind="modal"] > .portal-content > .portal-shadow-host > app-modal',
  );
  await expect(modal).toBeVisible();
  await expect(page.locator('app-modal-portal .portal-layer[data-kind="modal"]')).toHaveCount(1);

  const readFocusInsideModal = () =>
    page.evaluate(() => {
      let active: Element | null = document.activeElement;
      while (active?.shadowRoot?.activeElement) {
        active = active.shadowRoot.activeElement;
      }
      const modalEl = document
        .querySelector('app-modal-portal')
        ?.shadowRoot?.querySelector(
          '.portal-layer[data-kind="modal"] > .portal-content > .portal-shadow-host',
        )
        ?.shadowRoot?.querySelector('app-modal');
      let insideModal = false;
      if (modalEl && active) {
        let cur: Node | null = active;
        while (cur) {
          if (cur === modalEl) {
            insideModal = true;
            break;
          }
          cur = cur.parentNode ?? (cur as ShadowRoot).host ?? null;
        }
      }
      return {
        tag: active?.tagName ?? null,
        className: active instanceof HTMLElement ? active.className : '',
        insideModal,
      };
    });

  // Фокус в поле поиска должен попасть сам, без явной фокусировки: в реальном
  // Chromium rAF может опередить применение видимости портала (race-фикс в openModal).
  await expect
    .poll(async () => (await readFocusInsideModal()).insideModal, { timeout: 5_000 })
    .toBe(true);
  expect(await readFocusInsideModal()).toMatchObject({ tag: 'INPUT', className: 'filter-input' });

  for (let step = 1; step <= 5; step++) {
    await page.keyboard.press('Tab');
    const focusInfo = await readFocusInsideModal();
    expect(
      focusInfo.insideModal,
      `Focus escaped the modal after ${step} Tab press(es): ${JSON.stringify(focusInfo)}`,
    ).toBe(true);
  }

  await page.locator('app-storybook .sb-search-box').evaluate((el: HTMLElement) => el.focus());
  await page.keyboard.press('Tab');
  const recapturedFocus = await readFocusInsideModal();
  expect(
    recapturedFocus.insideModal,
    `Focus was not pulled back into the modal from outside: ${JSON.stringify(recapturedFocus)}`,
  ).toBe(true);
  expect(consoleErrors, 'Console errors while tabbing inside the modal').toEqual([]);

  await page.keyboard.press('Escape');
  await expect(page.locator('app-modal-portal .portal-layer')).toHaveCount(0);
  await expect(page.locator('app-modal-portal')).not.toHaveAttribute('active', '');
  await expect(page.locator('html')).not.toHaveClass(/has-open-portal/);
  expect(consoleErrors, 'Console errors after closing the modal').toEqual([]);
});
