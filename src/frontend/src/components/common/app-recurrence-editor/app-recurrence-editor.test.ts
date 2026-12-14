import { afterEach, describe, expect, it, vi } from 'vitest';
import { getTranslation } from '../../../i18n';
import { cleanupDom, settle } from '../../../test-utils/dom';
import './app-recurrence-editor';
import type {
  AppRecurrenceEditor,
  RecurrenceEditorChangeDetail,
} from './app-recurrence-editor';

const t = getTranslation('ru');
const txt = t.viewTexts.recurrenceEditor;

function mount(): AppRecurrenceEditor {
  const el = document.createElement('app-recurrence-editor') as AppRecurrenceEditor;
  document.body.append(el);
  return el;
}

function chips(el: AppRecurrenceEditor): HTMLButtonElement[] {
  return Array.from(el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.re-chip-btn'));
}

function chipByText(el: AppRecurrenceEditor, label: string): HTMLButtonElement {
  const btn = chips(el).find((b) => b.textContent?.trim() === label);
  if (!btn) throw new Error(`preset chip not found: ${label}`);
  return btn;
}

function listenChange(el: AppRecurrenceEditor): ReturnType<typeof vi.fn> {
  const fn = vi.fn((e: Event) => e);
  el.addEventListener('change', fn);
  return fn;
}

function lastDetail(fn: ReturnType<typeof vi.fn>): RecurrenceEditorChangeDetail {
  const last = fn.mock.calls[fn.mock.calls.length - 1][0] as CustomEvent<RecurrenceEditorChangeDetail>;
  return last.detail;
}

afterEach(() => {
  cleanupDom();
});

describe('app-recurrence-editor', () => {
  it('quick preset "every day" emits a valid canonical change', async () => {
    const el = mount();
    await settle(el);
    const onChange = listenChange(el);

    chipByText(el, txt.presetDaily).click();
    await settle(el);

    expect(onChange).toHaveBeenCalledTimes(1);
    const detail = lastDetail(onChange);
    expect(detail.value).toBe('RRULE:FREQ=DAILY');
    expect(detail.rrule).toBe('RRULE:FREQ=DAILY');
    expect(detail.isValid).toBe(true);
    expect(detail.rule?.freq).toBe('DAILY');
    expect(detail.summary).toBe(t.reminders.rfcFreqEvery.DAILY(1));
  });

  it('includePrefix=false emits the body without the RRULE: prefix', async () => {
    const el = mount();
    el.includePrefix = false;
    await settle(el);
    const onChange = listenChange(el);

    chipByText(el, txt.presetDaily).click();
    await settle(el);

    expect(lastDetail(onChange).value).toBe('FREQ=DAILY');
  });

  it('interval stepper increments and re-emits', async () => {
    const el = mount();
    await settle(el);
    chipByText(el, txt.presetDaily).click();
    await settle(el);

    const onChange = listenChange(el);
    const plus = el.shadowRoot!.querySelector<HTMLButtonElement>('button[aria-label="+"]');
    expect(plus).not.toBeNull();
    plus!.click();
    await settle(el);

    expect(lastDetail(onChange).value).toBe('RRULE:FREQ=DAILY;INTERVAL=2');
  });

  it('one-time preset emits an empty value with the one-time summary', async () => {
    const el = mount();
    await settle(el);
    const onChange = listenChange(el);

    chipByText(el, txt.presetOnce).click();
    await settle(el);

    const detail = lastDetail(onChange);
    expect(detail.value).toBe('');
    expect(detail.rule).toBeNull();
    expect(detail.isValid).toBe(true);
    expect(detail.summary).toBe(txt.summaryOnce);
  });

  it('hydrates a matching value and activates the preset chip', async () => {
    const el = mount();
    el.value = 'FREQ=MONTHLY;BYMONTHDAY=13;BYDAY=FR';
    await settle(el);

    const chip = chipByText(el, txt.presetFriday13);
    expect(chip.classList.contains('is-active')).toBe(true);
  });

  it('shows a parse error for an invalid value and emits nothing', async () => {
    const el = mount();
    const onChange = listenChange(el);
    el.value = 'FREQ=NOPE';
    await settle(el);

    expect(el.shadowRoot!.textContent).toContain(t.reminders.rruleErrors.invalid_freq);
    expect(onChange).not.toHaveBeenCalled();
  });
});
