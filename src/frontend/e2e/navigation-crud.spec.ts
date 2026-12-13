import { expect, test } from '@playwright/test';
import { loginAsEditor, trackConsoleErrors } from './helpers';

const DUE_DATE = '2026-12-20';

test('core views navigate via the sidebar and render without console errors', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await loginAsEditor(page);

  // Sidebar buttons carry badge counters in their accessible name
  // («Напоминания 3»), so match by anchored prefix instead of exact name.
  const views: Array<[buttonName: RegExp, selector: string]> = [
    [/^Проекты/, 'app-projects'],
    [/^Календарь/, 'app-calendar'],
    [/^Напоминания/, 'app-reminders'],
    [/^Дашборд/, 'app-dashboard'],
  ];
  for (const [name, selector] of views) {
    await page.getByRole('button', { name }).first().click();
    await expect(page.locator(selector)).toBeVisible({ timeout: 15_000 });
  }
  expect(errors, 'Console errors during navigation').toEqual([]);
});

test('reminder CRUD: create, edit title, delete via confirm dialog', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await loginAsEditor(page);
  await page.getByRole('button', { name: /^Напоминания/ }).first().click();
  await expect(page.locator('app-reminders')).toBeVisible({ timeout: 15_000 });

  const title = `E2E напоминание ${Date.now()}`;
  const editedTitle = `${title} (изменено)`;

  // --- create ---
  await page.getByRole('button', { name: 'Новое напоминание' }).first().click();
  const form = page.locator('app-reminder-form');
  // The form owns several app-modals (main form, recurrence editor, channel
  // delete confirm); the OPEN main modal is moved into the portal, so match it
  // globally by its body marker instead of scoping under the form element.
  const formModal = page.locator('app-modal:has(.reminder-form-body)');
  await expect(formModal).toBeVisible();
  await formModal.locator('app-input[label="Заголовок напоминания"] input').fill(title);
  // app-date-input is a custom picker; drive it through its documented
  // CustomEvent('change', { detail: { value } }) fallback path. The open
  // modal lives in the portal, so locate via Playwright (pierces shadow DOM)
  // and dispatch from the element handle.
  const dateHandle = await page
    .locator('app-modal:has(.reminder-form-body) app-date-input')
    .first()
    .elementHandle();
  if (!dateHandle) throw new Error('app-date-input not found');
  await page.evaluate(
    ({ el, value }) => {
      (el as Element).dispatchEvent(new CustomEvent('change', { detail: { value }, bubbles: true }));
    },
    { el: dateHandle, value: DUE_DATE },
  );
  await formModal.getByRole('button', { name: 'Сохранить' }).first().click();
  await expect(formModal).toBeHidden();

  // Exact-title card lookup: substring hasText would also match the edited
  // title (editedTitle contains title), so anchor the text to the card title.
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactCard = (t: string) =>
    page
      .locator('app-reminder-card')
      .filter({
        has: page.locator('.rem-card-title', { hasText: new RegExp(`^\\s*${esc(t)}\\s*$`) }),
      });

  await expect(exactCard(title)).toHaveCount(1, { timeout: 10_000 });
  expect(errors, 'Console errors after create').toEqual([]);

  // --- edit ---
  await exactCard(title).locator('app-button[action="edit"]').click();
  await expect(formModal).toBeVisible();
  await formModal.locator('app-input[label="Заголовок напоминания"] input').fill(editedTitle);
  await formModal.getByRole('button', { name: 'Сохранить' }).first().click();
  await expect(exactCard(editedTitle)).toHaveCount(1, { timeout: 10_000 });
  await expect(exactCard(title)).toHaveCount(0);
  expect(errors, 'Console errors after edit').toEqual([]);

  // --- delete ---
  await exactCard(editedTitle).locator('app-button[action="delete"]').click();
  // The confirm dialog host stays in the view tree (empty); its visible modal
  // lives in the portal — match it by caption.
  const confirm = page.locator('app-modal', { hasText: 'Удалить напоминание?' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Удалить' }).first().click();
  await expect(exactCard(editedTitle)).toHaveCount(0, { timeout: 10_000 });
  expect(errors, 'Console errors after delete').toEqual([]);
});
