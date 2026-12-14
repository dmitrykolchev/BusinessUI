import { afterEach, describe, expect, it, vi } from 'vitest';
import { getTranslation } from '../../../i18n';
import { store } from '../../../state/store';
import { cleanupDom, settle } from '../../../test-utils/dom';
import '../../common/app-data-grid-column/app-data-grid-column';
import './app-data-grid';
import type {
  AppDataGrid,
  DataGridRowClickDetail,
  DataGridSelectionChangeDetail,
} from './app-data-grid';

const t = getTranslation('ru');

interface TestRow extends Record<string, unknown> {
  id: string;
  name: string;
  age: number;
}

function mountGrid(rows: TestRow[], overrides: Partial<AppDataGrid> = {}): AppDataGrid {
  const el = document.createElement('app-data-grid') as AppDataGrid;
  el.virtual = false;
  el.rows = rows;
  Object.assign(el, overrides);
  el.innerHTML =
    '<app-data-grid-column field="name" caption="Имя"></app-data-grid-column>' +
    '<app-data-grid-column field="age" caption="Возраст"></app-data-grid-column>';
  document.body.append(el);
  return el;
}

function bodyRows(el: AppDataGrid): HTMLElement[] {
  return Array.from(el.shadowRoot!.querySelectorAll('tbody tr'));
}

function headerByCaption(el: AppDataGrid, caption: string): HTMLElement {
  const th = Array.from(el.shadowRoot!.querySelectorAll('th')).find((h) =>
    h.querySelector('.th-label')?.textContent?.trim() === caption
  );
  if (!th) throw new Error(`header not found: ${caption}`);
  return th;
}

afterEach(() => {
  cleanupDom();
});

describe('app-data-grid', () => {
  it('renders rows from the rows prop with slotted columns', async () => {
    const el = mountGrid([
      { id: 'r1', name: 'Beta', age: 30 },
      { id: 'r2', name: 'Alpha', age: 25 },
    ]);
    await settle(el);

    expect(bodyRows(el)).toHaveLength(2);
    expect(el.shadowRoot!.querySelectorAll('th').length).toBeGreaterThanOrEqual(2);
    expect(el.shadowRoot!.textContent).toContain('Beta');
  });

  it('paginates to the table page size with a footer', async () => {
    const rows: TestRow[] = Array.from({ length: 12 }, (_, i) => ({
      id: `r${i}`,
      name: `Row ${i}`,
      age: i,
    }));
    const el = mountGrid(rows);
    await settle(el);

    expect(bodyRows(el)).toHaveLength(store.customization.tablePageSize);
    expect(el.shadowRoot!.querySelector('app-pagination')).not.toBeNull();
  });

  it('header click sorts ascending then descending', async () => {
    const el = mountGrid([
      { id: 'r1', name: 'Beta', age: 30 },
      { id: 'r2', name: 'Alpha', age: 25 },
      { id: 'r3', name: 'Gamma', age: 10 },
    ]);
    await settle(el);

    const th = headerByCaption(el, 'Возраст');
    th.click();
    await settle(el);
    expect(th.getAttribute('aria-sort')).toBe('ascending');
    expect(bodyRows(el)[0].textContent).toContain('Gamma');

    th.click();
    await settle(el);
    expect(th.getAttribute('aria-sort')).toBe('descending');
    expect(bodyRows(el)[0].textContent).toContain('Beta');
  });

  it('emits sort-change with rules when external-sort is set', async () => {
    const el = mountGrid([{ id: 'r1', name: 'Beta', age: 30 }], { externalSort: true });
    await settle(el);
    const onSort = vi.fn((e: Event) => e);
    el.addEventListener('sort-change', onSort);

    headerByCaption(el, 'Имя').click();
    await settle(el);

    expect(onSort).toHaveBeenCalledTimes(1);
    const detail = (onSort.mock.calls[0][0] as CustomEvent).detail;
    expect(detail.sortRules).toEqual([{ field: 'name', direction: 'asc' }]);
  });

  it('row click emits row-click with the row id', async () => {
    const el = mountGrid([
      { id: 'r1', name: 'Beta', age: 30 },
      { id: 'r2', name: 'Alpha', age: 25 },
    ]);
    await settle(el);
    const onRowClick = vi.fn((e: Event) => e);
    el.addEventListener('row-click', onRowClick);

    // first td is the select column (stopPropagation); click a data cell instead
    const cells = bodyRows(el)[1].querySelectorAll('td');
    cells[cells.length - 1].dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle(el);

    expect(onRowClick).toHaveBeenCalledTimes(1);
    const detail = (onRowClick.mock.calls[0][0] as CustomEvent<DataGridRowClickDetail>).detail;
    expect(detail.id).toBe('r2');
  });

  it('row checkbox emits selection-change', async () => {
    const el = mountGrid([{ id: 'r1', name: 'Beta', age: 30 }]);
    await settle(el);
    const onSel = vi.fn((e: Event) => e);
    el.addEventListener('selection-change', onSel);

    const checkbox = bodyRows(el)[0].querySelector('app-checkbox')!;
    checkbox.shadowRoot!.querySelector<HTMLElement>('[role="checkbox"]')!.click();
    await settle(el);

    expect(onSel).toHaveBeenCalledTimes(1);
    const detail = (onSel.mock.calls[0][0] as CustomEvent<DataGridSelectionChangeDetail>).detail;
    expect(detail.selectedIds).toEqual(['r1']);
  });

  it('shows the empty cell when there are no rows', async () => {
    const el = mountGrid([]);
    await settle(el);

    expect(el.shadowRoot!.querySelector('.empty-cell')!.textContent!.trim()).toBe(
      t.grid.noMatchingRecords
    );
  });
});
