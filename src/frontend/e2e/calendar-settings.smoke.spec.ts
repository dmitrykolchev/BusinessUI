import { expect, test } from '@playwright/test';
import { loginAsEditor, trackConsoleErrors } from './helpers';

test('calendar internal modes switch between schedule, absences and production', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await loginAsEditor(page);

  await page.getByRole('button', { name: /^Календарь/ }).first().click();
  await expect(page.locator('app-calendar')).toBeVisible({ timeout: 15_000 });

  const calendar = page.locator('app-calendar');
  const modeSwitch = calendar.locator('.mode-bar app-segmented-switch');

  await modeSwitch.getByRole('radio', { name: 'Отсутствия и доступность' }).click();
  await expect(calendar.locator('.timeline-table')).toBeVisible({ timeout: 10_000 });

  await modeSwitch.getByRole('radio', { name: 'Производственный календарь' }).click();
  await expect(calendar.locator('.prod-year-grid')).toBeVisible({ timeout: 10_000 });

  await modeSwitch.getByRole('radio', { name: 'Расписание' }).click();
  await expect(calendar.locator('.calendar-shell')).toBeVisible({ timeout: 10_000 });

  expect(errors, 'Console errors during calendar mode switching').toEqual([]);
});

test('interface settings opens for a user granted system:settings:view', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await loginAsEditor(page);

  // EMPLOYEE lacks system:settings:view by default; grant it in-memory for this
  // isolated browser context (same pattern as entity-lookup.smoke.spec.ts), then
  // drive the state-based navigation the app uses.
  await page.evaluate(async () => {
    const storeUrl = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .find((name) => name.includes('/src/state/store.ts'));
    if (!storeUrl) throw new Error('Loaded store module URL not found');
    const { store } = await import(/* @vite-ignore */ storeUrl);
    const role = store.rbacPolicy.applicationRoles.find((r: { code: string }) => r.code === 'EMPLOYEE');
    if (role && !role.permissions.includes('system:settings:view')) {
      role.permissions.push('system:settings:view');
      store.rbacPolicy = { ...store.rbacPolicy };
    }
    store.setActiveView('interface-settings');
  });

  await expect(page.locator('app-interface-settings')).toBeVisible({ timeout: 15_000 });
  expect(errors, 'Console errors on the interface settings page').toEqual([]);
});
