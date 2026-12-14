import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getTranslation } from '../../../i18n';
import { store } from '../../../state/store';
import { cleanupDom, settle } from '../../../test-utils/dom';
import './app-calendar';
import type { AppCalendar } from './app-calendar';

const t = getTranslation('ru');
const vc = t.viewTexts.calendar;

function mount(): AppCalendar {
  const el = document.createElement('app-calendar') as AppCalendar;
  document.body.append(el);
  return el;
}

async function clickMode(el: AppCalendar, label: string): Promise<void> {
  const sw = el.shadowRoot!.querySelector('app-segmented-switch')!;
  const btn = Array.from(sw.shadowRoot!.querySelectorAll<HTMLButtonElement>('.segment-btn')).find(
    (b) => b.textContent?.trim() === label
  );
  if (!btn) throw new Error(`mode button not found: ${label}`);
  btn.click();
  await settle(el);
}

function clickNavButton(el: AppCalendar, match: (btn: HTMLElement) => boolean): void {
  const btn = Array.from(el.shadowRoot!.querySelectorAll<HTMLElement>('app-button')).find(match);
  if (!btn) throw new Error('nav button not found');
  btn.click();
}

beforeEach(() => {
  cleanupDom();
  store.setViewMode('calendar', 'schedule');
});

afterEach(() => {
  cleanupDom();
  store.setViewMode('calendar', 'schedule');
});

describe('app-calendar', () => {
  it('renders the schedule mode with KPI strip by default', async () => {
    const el = mount();
    await settle(el);

    expect(el.shadowRoot!.querySelector('.calendar-shell')).not.toBeNull();
    expect(el.shadowRoot!.querySelectorAll('app-metric-card')).toHaveLength(3);
    expect(el.shadowRoot!.querySelector('.period-title')!.textContent!.trim()).toBeTruthy();
  });

  it('switching to production renders the production grid and syncs the store mode', async () => {
    const el = mount();
    await settle(el);

    await clickMode(el, vc.modeProduction);

    expect(store.viewModeFor('calendar')).toBe('production');
    expect(el.shadowRoot!.querySelector('.prod-year-grid')).not.toBeNull();
    expect(el.shadowRoot!.querySelector('.calendar-shell')).toBeNull();

    await clickMode(el, vc.modeSchedule);
    expect(store.viewModeFor('calendar')).toBe('schedule');
    expect(el.shadowRoot!.querySelector('.calendar-shell')).not.toBeNull();
  });

  it('switching to absences renders the absence timeline', async () => {
    const el = mount();
    await settle(el);

    await clickMode(el, vc.modeAbsences);

    expect(store.viewModeFor('calendar')).toBe('absences');
    expect(el.shadowRoot!.querySelector('.timeline-table')).not.toBeNull();
  });

  it('month navigation moves the period label and today resets it', async () => {
    const el = mount();
    await settle(el);

    const label = () => el.shadowRoot!.querySelector('.period-title')!.textContent!.trim();
    const before = label();

    const now = new Date();
    let pm = now.getMonth() - 1;
    let py = now.getFullYear();
    if (pm < 0) {
      pm = 11;
      py -= 1;
    }

    clickNavButton(el, (b) => b.getAttribute('aria-label') === t.pagination.prev);
    await settle(el);
    expect(label()).toBe(`${t.calendar.months[pm]} ${py}`);

    clickNavButton(el, (b) => b.textContent?.includes(t.calendar.today) === true);
    await settle(el);
    expect(label()).toBe(before);
  });
});
