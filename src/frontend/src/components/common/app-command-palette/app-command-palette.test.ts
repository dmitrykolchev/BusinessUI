import { afterEach, describe, expect, it, vi } from 'vitest';
import { getTranslation } from '../../../i18n';
import { cleanupDom, settle } from '../../../test-utils/dom';
import './app-command-palette';
import type {
  AppCommandPalette,
  CommandPaletteCloseDetail,
} from './app-command-palette';

const cp = getTranslation('ru').viewTexts.commandPalette;

function mount(): AppCommandPalette {
  const el = document.createElement('app-command-palette') as AppCommandPalette;
  document.body.append(el);
  return el;
}

function shadow(el: AppCommandPalette): ShadowRoot {
  return el.shadowRoot!;
}

function typeQuery(el: AppCommandPalette, query: string): void {
  const input = shadow(el).querySelector<HTMLInputElement>('.search-input')!;
  input.value = query;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

function pressKey(el: AppCommandPalette, key: string, target?: HTMLElement): void {
  const node = target ?? shadow(el).querySelector<HTMLElement>('.palette-shell')!;
  node.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true }));
}

function listenClose(el: AppCommandPalette): ReturnType<typeof vi.fn> {
  const fn = vi.fn((e: Event) => e);
  el.addEventListener('close', fn);
  return fn;
}

function lastCloseDetail(fn: ReturnType<typeof vi.fn>): CommandPaletteCloseDetail | undefined {
  if (fn.mock.calls.length === 0) return undefined;
  const last = fn.mock.calls[fn.mock.calls.length - 1][0] as CustomEvent<CommandPaletteCloseDetail>;
  return last.detail;
}

afterEach(() => {
  cleanupDom();
});

describe('app-command-palette', () => {
  it('renders nothing while closed and results while open', async () => {
    const el = mount();
    await settle(el);
    expect(shadow(el).querySelector('.palette-shell')).toBeNull();

    el.open = true;
    await settle(el);
    expect(shadow(el).querySelector('.palette-shell')).not.toBeNull();
    expect(shadow(el).querySelectorAll('.result-item').length).toBeGreaterThan(0);
  });

  it('ranks an exact title match first', async () => {
    const el = mount();
    el.open = true;
    await settle(el);

    typeQuery(el, cp.actionCreateTask);
    await settle(el);

    const firstTitle = shadow(el).querySelector('.result-item .result-title')?.textContent?.trim();
    expect(firstTitle).toBe(cp.actionCreateTask);
  });

  it('shows the empty box for a non-matching query and clears via the clear button', async () => {
    const el = mount();
    el.open = true;
    await settle(el);

    typeQuery(el, 'zzzz-no-such-command');
    await settle(el);
    expect(shadow(el).querySelector('.empty-box')).not.toBeNull();

    shadow(el).querySelector<HTMLButtonElement>('.clear-btn')!.click();
    await settle(el);
    expect(shadow(el).querySelector('.empty-box')).toBeNull();
    expect(shadow(el).querySelectorAll('.result-item').length).toBeGreaterThan(0);
  });

  it('clicking a result closes the palette with its id', async () => {
    const el = mount();
    el.open = true;
    await settle(el);
    const onClose = listenClose(el);

    shadow(el).querySelector<HTMLButtonElement>('.result-item')!.click();
    await settle(el);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(lastCloseDetail(onClose)?.selectedId).toBeTruthy();
  });

  it('Escape closes without a selection', async () => {
    const el = mount();
    el.open = true;
    await settle(el);
    const onClose = listenClose(el);

    pressKey(el, 'Escape');
    await settle(el);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(lastCloseDetail(onClose)?.selectedId).toBeUndefined();
  });

  it('ArrowDown moves the selection and Enter from the search input selects it', async () => {
    const el = mount();
    el.open = true;
    await settle(el);

    pressKey(el, 'ArrowDown');
    await settle(el);
    const items = Array.from(shadow(el).querySelectorAll('.result-item'));
    expect(items[1].classList.contains('is-selected')).toBe(true);

    const onClose = listenClose(el);
    pressKey(el, 'Enter', shadow(el).querySelector<HTMLElement>('.search-input')!);
    await settle(el);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(lastCloseDetail(onClose)?.selectedId).toBeTruthy();
  });

  it('group chips filter results by kind', async () => {
    const el = mount();
    el.open = true;
    await settle(el);

    const chips = Array.from(shadow(el).querySelectorAll<HTMLButtonElement>('.group-chip'));
    chips[1].click(); // 'actions'
    await settle(el);

    const kinds = Array.from(shadow(el).querySelectorAll('.result-kind')).map((n) =>
      n.textContent?.trim()
    );
    expect(kinds.length).toBeGreaterThan(0);
    // the 'actions' group mixes action items and navigation views
    const allowed = new Set([cp.categoryLabels.action, cp.categoryLabels.view]);
    expect(kinds.every((k) => allowed.has(k))).toBe(true);
    expect(kinds).toContain(cp.categoryLabels.action);
  });
});
