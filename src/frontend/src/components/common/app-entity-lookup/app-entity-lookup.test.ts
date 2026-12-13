import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import './app-entity-lookup';
import type {
  AppEntityLookup,
  EntityLookupAdapter,
  EntityLookupChangeDetail,
  EntityLookupColumn,
  EntityLookupItem,
} from './app-entity-lookup';
import type { AppModal } from '../app-modal/app-modal';
import type { AppDataGrid } from '../../views/app-data-grid/app-data-grid';
import type { AppDataGridColumn } from '../app-data-grid-column/app-data-grid-column';
import '../app-option/app-option';
import {
  cleanupDom,
  deepActiveElement,
  flushAnimationFrames,
  installAnimationStub,
  settle,
} from '../../../test-utils/dom';

const ITEMS: EntityLookupItem[] = [
  { id: 'e1', code: 'EMP-001', name: 'Alice', subtitle: 'Engineering' },
  { id: 'e2', code: 'EMP-002', name: 'Bob', subtitle: 'Design' },
  { id: 'e3', code: 'EMP-003', name: 'Carol', subtitle: 'Engineering' },
];

interface LookupInternals {
  modalOpen: boolean;
  modalRows: EntityLookupItem[];
  modalDraftSelected: Map<string, EntityLookupItem>;
  slottedColumns: EntityLookupColumn[];
  declarativeItems: EntityLookupItem[];
  modalElementRef: { value?: AppModal };
  modalDataGridRef: { value?: AppDataGrid };
  collectModalFocusables(modalEl: Element): HTMLElement[];
}

function internals(el: AppEntityLookup): LookupInternals {
  return el as unknown as LookupInternals;
}

function setupFetchMock() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const q = url.searchParams.get('q')?.trim().toLowerCase() ?? '';
    const filtered = q
      ? ITEMS.filter((item) => item.name.toLowerCase().includes(q) || item.code.toLowerCase().includes(q))
      : ITEMS;
    return new Response(JSON.stringify({ items: filtered, totalCount: filtered.length }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);

  const adapter: EntityLookupAdapter = {
    async query(params) {
      const res = await fetch(`/api/entities?q=${encodeURIComponent(params.query ?? '')}`, {
        signal: params.signal,
      });
      return res.json();
    },
  };
  return { fetchMock, adapter };
}

async function mountLookup(mode: 'single' | 'multiple' = 'single', values: string[] = []) {
  const { fetchMock, adapter } = setupFetchMock();
  const el = document.createElement('app-entity-lookup') as AppEntityLookup;
  el.mode = mode;
  el.values = values;
  el.selectedItems = values.map((id) => ITEMS.find((item) => item.id === id)!);
  el.dataSource = adapter;
  document.body.appendChild(el);
  await settle(el);
  return { el, fetchMock };
}

async function openLookupModal(el: AppEntityLookup): Promise<AppModal> {
  el.shadowRoot!.querySelector<HTMLButtonElement>('.browse-btn')!.click();
  await settle(el);
  const modal = internals(el).modalElementRef.value!;
  await settle(modal);
  flushAnimationFrames();
  await settle(el, modal);
  return modal;
}

function pressTab(shiftKey = false): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
  window.dispatchEvent(event);
  return event;
}

describe('app-entity-lookup modal', () => {
  beforeEach(() => {
    cleanupDom();
    vi.useFakeTimers();
    installAnimationStub();
  });

  afterEach(() => {
    cleanupDom();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('loads modal rows through a mocked fetch and focuses the search input after two rAF ticks', async () => {
    const { el, fetchMock } = await mountLookup();
    await openLookupModal(el);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/entities?q=');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(internals(el).modalRows.map((r) => r.id)).toEqual(['e1', 'e2', 'e3']);

    const modal = internals(el).modalElementRef.value!;
    const search = modal.querySelector('input.filter-input');
    expect(deepActiveElement()).toBe(search);
  });

  it('retries the modal search focus on subsequent frames when the first focus() lands before portal visibility', async () => {
    // Имитация гонки реального Chromium: первый focus() проходит молча (портал
    // ещё не видим), ретраи на следующих кадрах должны довести фокус до поля.
    const focusSpy = vi
      .spyOn(HTMLInputElement.prototype, 'focus')
      .mockImplementationOnce(() => {});
    const { el } = await mountLookup();
    await openLookupModal(el);

    const search = internals(el).modalElementRef.value!.querySelector('input.filter-input');
    expect(deepActiveElement()).toBe(search);
    expect(focusSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
    focusSpy.mockRestore();
  });

  it('traps Tab and Shift+Tab inside the modal and pulls focus back when it escapes outside', async () => {
    const outside = document.createElement('button');
    outside.textContent = 'Outside';
    document.body.appendChild(outside);

    const { el } = await mountLookup('multiple');
    const modal = await openLookupModal(el);
    const focusables = internals(el).collectModalFocusables(modal);
    expect(focusables.length).toBeGreaterThan(3);

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    last.focus();
    expect(deepActiveElement()).toBe(last);
    expect(pressTab().defaultPrevented).toBe(true);
    expect(deepActiveElement()).toBe(first);

    first.focus();
    expect(pressTab(true).defaultPrevented).toBe(true);
    expect(deepActiveElement()).toBe(last);

    outside.focus();
    expect(deepActiveElement()).toBe(outside);
    pressTab();
    expect(deepActiveElement()).toBe(first);

    outside.focus();
    pressTab(true);
    expect(deepActiveElement()).toBe(last);

    pressTab();
    expect(internals(el).modalOpen).toBe(true);
  });

  it('does not intercept Tab when the modal is closed', async () => {
    const { el } = await mountLookup();
    expect(pressTab().defaultPrevented).toBe(false);
    expect(internals(el).modalOpen).toBe(false);
  });

  it('commits a single selection on row click, closes the modal and emits change', async () => {
    const { el } = await mountLookup('single');
    const changes: EntityLookupChangeDetail[] = [];
    el.addEventListener('change', (e) => changes.push((e as CustomEvent<EntityLookupChangeDetail>).detail));
    await openLookupModal(el);

    const row = internals(el).modalRows[1];
    internals(el).modalDataGridRef.value!.dispatchEvent(
      new CustomEvent('row-click', { detail: { row, id: row.id }, bubbles: true, composed: true }),
    );
    await settle(el);

    expect(el.value).toBe('e2');
    expect(el.values).toEqual(['e2']);
    expect(el.shadowRoot?.querySelector<HTMLInputElement>('.lookup-input')?.value).toBe('Bob');
    expect(internals(el).modalOpen).toBe(false);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ mode: 'single', value: 'e2', values: ['e2'], selectedItem: { id: 'e2' } });
  });

  it('accumulates multiple draft selections, commits only on confirm and discards on cancel', async () => {
    const { el } = await mountLookup('multiple', ['e1']);
    const changes: EntityLookupChangeDetail[] = [];
    el.addEventListener('change', (e) => changes.push((e as CustomEvent<EntityLookupChangeDetail>).detail));
    const modal = await openLookupModal(el);
    const grid = internals(el).modalDataGridRef.value!;

    grid.dispatchEvent(new CustomEvent('row-click', { detail: { row: ITEMS[1], id: 'e2' }, bubbles: true, composed: true }));
    await settle(el);
    expect(internals(el).modalOpen).toBe(true);
    expect(Array.from(internals(el).modalDraftSelected.keys())).toEqual(['e1', 'e2']);
    expect(changes).toHaveLength(0);

    const buttons = Array.from(modal.querySelectorAll('app-button'));
    buttons.find((b) => b.getAttribute('variant') === 'secondary')!.shadowRoot!.querySelector('button')!.click();
    await settle(el);
    expect(internals(el).modalOpen).toBe(false);
    expect(el.values).toEqual(['e1']);
    expect(changes).toHaveLength(0);

    await openLookupModal(el);
    grid.dispatchEvent(new CustomEvent('row-click', { detail: { row: ITEMS[1], id: 'e2' }, bubbles: true, composed: true }));
    await settle(el);
    buttons.find((b) => b.getAttribute('variant') === 'primary')!.shadowRoot!.querySelector('button')!.click();
    await settle(el);

    expect(internals(el).modalOpen).toBe(false);
    expect(el.values).toEqual(['e1', 'e2']);
    expect(changes).toHaveLength(1);
    expect(changes[0].selectedItems.map((i) => i.id)).toEqual(['e1', 'e2']);
  });

  it('closes via Cancel button or Escape without committing and restores focus to the input', async () => {
    const { el } = await mountLookup('single');
    const changes: EntityLookupChangeDetail[] = [];
    el.addEventListener('change', (e) => changes.push((e as CustomEvent<EntityLookupChangeDetail>).detail));

    const modal = await openLookupModal(el);
    const cancelBtn = Array.from(modal.querySelectorAll('app-button'))
      .find((b) => b.getAttribute('variant') === 'secondary')!
      .shadowRoot!.querySelector('button')!;
    cancelBtn.click();
    await settle(el, modal);
    expect(internals(el).modalOpen).toBe(false);
    expect(changes).toHaveLength(0);
    flushAnimationFrames();
    expect(deepActiveElement()).toBe(el.shadowRoot?.querySelector('.lookup-input'));

    await openLookupModal(el);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await settle(el, modal);
    expect(internals(el).modalOpen).toBe(false);
    expect(modal.open).toBe(false);
    expect(changes).toHaveLength(0);
    flushAnimationFrames();
    expect(deepActiveElement()).toBe(el.shadowRoot?.querySelector('.lookup-input'));
  });
});

describe('app-entity-lookup declarative children idempotency', () => {
  beforeEach(() => {
    cleanupDom();
    vi.useFakeTimers();
    installAnimationStub();
  });

  afterEach(() => {
    cleanupDom();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function mountDeclarativeLookup(): Promise<AppEntityLookup> {
    const el = document.createElement('app-entity-lookup') as AppEntityLookup;
    el.innerHTML = `
      <app-data-grid-column field="code" caption="Code" sortable="true"></app-data-grid-column>
      <app-data-grid-column field="name" caption="Name" sortable="false"></app-data-grid-column>
      <app-option value="o1" code="OPT-1" label="Option One" subtitle="First"></app-option>
    `;
    document.body.appendChild(el);
    await settle(el);
    el.shadowRoot!.querySelector('slot')!.dispatchEvent(new Event('slotchange'));
    await settle(el);
    return el;
  }

  it('reuses slottedColumns and declarativeItems references on repeated column-change events without scheduling renders', async () => {
    const el = await mountDeclarativeLookup();
    const state = internals(el);
    expect(state.slottedColumns.map((c) => c.field)).toEqual(['code', 'name']);
    expect(state.declarativeItems.map((i) => i.id)).toEqual(['o1']);

    const colsRef = state.slottedColumns;
    const itemsRef = state.declarativeItems;
    const lightColumn = el.querySelector('app-data-grid-column')!;

    for (let i = 0; i < 5; i++) {
      lightColumn.dispatchEvent(new CustomEvent('column-change', { bubbles: true, composed: true }));
      await settle(el);
      expect(state.slottedColumns).toBe(colsRef);
      expect(state.declarativeItems).toBe(itemsRef);
      expect(el.isUpdatePending).toBe(false);
    }
  });

  it('ignores column-change events originating from modal grid columns inside the shadow root', async () => {
    const { adapter } = setupFetchMock();
    const el = await mountDeclarativeLookup();
    el.dataSource = adapter;
    await openLookupModal(el);
    await settle(el);

    const state = internals(el);
    const colsRef = state.slottedColumns;
    const modalColumn = state.modalDataGridRef.value?.querySelector('app-data-grid-column');
    if (modalColumn) {
      for (let i = 0; i < 3; i++) {
        modalColumn.dispatchEvent(new CustomEvent('column-change', { bubbles: true, composed: true }));
      }
    } else {
      const internalGridColumn = document.createElement('app-data-grid-column');
      el.shadowRoot!.appendChild(internalGridColumn);
      internalGridColumn.dispatchEvent(new CustomEvent('column-change', { bubbles: true, composed: true }));
    }
    await settle(el);

    expect(state.slottedColumns).toBe(colsRef);
    expect(el.isUpdatePending).toBe(false);
  });

  it('updates slottedColumns when a declarative column actually changes', async () => {
    const el = await mountDeclarativeLookup();
    const state = internals(el);
    const prevRef = state.slottedColumns;
    const firstColumn = el.querySelector('app-data-grid-column') as AppDataGridColumn;

    firstColumn.caption = 'Employee code';
    await settle(firstColumn);
    await settle(el);

    expect(state.slottedColumns).not.toBe(prevRef);
    expect(state.slottedColumns[0].caption).toBe('Employee code');
  });
});
