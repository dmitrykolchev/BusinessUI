import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import { Task } from '../../../types';
import './app-data-grid';
import '../../common/app-data-grid-column/app-data-grid-column';

function buildVirtualStoryRows(count: number): Record<string, unknown>[] {
  const statuses = ['backlog', 'todo', 'in_progress', 'review', 'done'] as const;
  const priorities = ['low', 'medium', 'high', 'urgent'] as const;
  const assignees = ['user-1', 'user-2', 'user-3', 'user-4', 'user-5'];
  const projects = ['CORE', 'MOB', 'SEC', 'DATA'];
  const tagsPool = [
    ['Performance', 'Virtualization'],
    ['DataGrid', 'UI/UX'],
    ['Backend', 'API'],
    ['Security', 'Audit'],
  ];

  return Array.from({ length: count }, (_, i): Record<string, unknown> => {
    const status = statuses[(i * 3) % statuses.length];
    const priority = priorities[(i * 5) % priorities.length];
    const proj = projects[i % projects.length];
    const day = String(1 + (i % 28)).padStart(2, '0');
    const month = String(1 + ((i >> 2) % 12)).padStart(2, '0');
    const year = 2026 + (i % 2);
    const completed = status === 'done' ? 2 : status === 'in_progress' ? 1 : 0;

    return {
      id: `${proj}-${1000 + i}`,
      projectId: `proj-${(i % 4) + 1}`,
      title: `Виртуальная задача #${i + 1}: оптимизация модуля ${proj}`,
      status,
      priority,
      assigneeId: assignees[i % assignees.length],
      startDate: `${year}-${month}-01`,
      dueDate: `${year}-${month}-${day}`,
      tags: tagsPool[i % tagsPool.length],
      subtasks: [
        { id: `s1-${i}`, title: 'Step 1', completed: completed >= 1 },
        { id: `s2-${i}`, title: 'Step 2', completed: completed >= 2 },
      ],
    } satisfies Partial<Task> & Record<string, unknown>;
  });
}

const VIRTUAL_DEMO_ROWS = buildVirtualStoryRows(1500);

export const meta: ComponentStoryMeta = {
  title: 'Views/DataGrid',
  component: 'app-data-grid',
  description:
    'Universal declarative enterprise data grid composed with <app-data-grid-column>, featuring a drag-to-group dropbar with grid configuration menu (column visibility, expand/collapse groups, export dialog in CSV/XLS/JSON), strictly fixed configurable row height, default sortable/groupable columns, column footer totals (count/sum/avg/min/max with show-totals), and built-in kebab actions column. Embedded in dialogs: toolbar/footer can be hidden (hide-toolbar / hide-footer) and the scrollbar-gutter reservation disabled via the --grid-scrollbar-gutter: auto CSS variable (precedent: app-entity-lookup modal).',
  category: 'Views',
  childrenDoc: {
    'app-data-grid-column':
      'Declarative column config child (field, caption, width, resizable, hidden, sortable=true, groupable=true, total-function, show-totals, cell-type="actions", template, sortValue)',
  },
  propsDoc: {
    rows: 'Row objects rendered by the grid',
    rowKey: 'Field holding the row identity (attribute row-key); default id — used for selection, grouping and expansion',
    selectedKeys: 'Keys of the currently selected rows (property binding, array)',
    selectable: 'Enables the row selection column; false renders no checkbox column',
    virtual: 'Virtualized row windowing (default true) — only visible rows render in high-volume lists',
    emptyText: 'Caption passed to the compact empty state when rows is empty (attribute empty-text)',
    exportFilename: 'Base name of the exported file (attribute export-filename); date and chosen extension are appended',
    groupBy: 'Field whose values define the first grouping level (attribute group-by); empty = no grouping',
    sortBy: 'Field currently used for sorting (attribute sort-by); arrow shown on its header',
    compact: 'High-density row layout (30px rows, tighter padding); falls back to the global density customization',
    rowHeight: 'Strictly fixed row height in pixels (attribute row-height); defaults to 42px (30px compact)',
    rowActions: 'Declarative kebab row action items (array or row callback) rendered automatically in actions column',
    hideDensitySwitch: 'Hides the row density switch (grid toolbar)',
    hideVirtualSwitch: 'Hides the virtualization switch (grid toolbar)',
    externalSort:
      'Disables internal sorting: rows render in the given order; sort-change is still emitted so the consumer applies its own order',
    hideToolbar: 'Hides the group dropbar (toolbar) — for embedded grids (modals)',
    hideFooter:
      'Hides the grid footer (totals + pagination) and disables internal page slicing — for embedded grids',
    keyboardNavigation:
      'Enables keyboard row navigation on the table container (ArrowUp/Down, Home/End, Space/Enter)',
    activeRowIndex: 'Index of the keyboard-active row; drives the .is-keyboard-active highlight',
  },
  eventsDoc: {
    'row-click': {
      detail: '{ row: Record<string, unknown>, id: string }',
      description: 'Fires when a row is clicked; carries the row data and its id',
    },
    'selection-change': {
      detail: '{ selectedIds: string[], selectedRows: Record<string, unknown>[] }',
      description: 'Fires when row selection changes',
    },
    'row-action': {
      detail: '{ actionId: string, row: Record<string, unknown>, rowId: string }',
      description: 'Fires when a built-in kebab row action item is selected',
    },
    'sort-change': {
      detail: '{ sortRules: GridSortRule[] }',
      description:
        'Fires when the sort rules change (header click); with external-sort the consumer applies the order itself',
    },
    'grid-scroll': {
      detail: '{ scrollTop, scrollHeight, clientHeight, remainingBottom }',
      description:
        'Fires on table scroll; remainingBottom feeds infinite-scroll loaders of embedded grids',
    },
    'row-activate': {
      detail: '{ row: Record<string, unknown>, id: string }',
      description: 'Fires when a row is activated via keyboard (Enter/Space)',
    },
    'active-row-change': {
      detail: '{ index: number }',
      description:
        'Fires when the keyboard-active row index changes (arrows, Home/End, row click)',
    },
  },
  stories: [
    {
      name: 'Interactive Declarative Data Grid',
      description: 'Composed with <app-data-grid-column> using caption, sortable, groupable, resizable, and hidden',
      render: () => html`
        <div style="height: 540px; width: 100%; display: flex; flex-direction: column; border: 1px solid var(--border-subtle, #334155); border-radius: var(--radius-lg, 12px); overflow: hidden;">
          <app-data-grid>
            <app-data-grid-column field="id" caption="Код" width="105" min-width="80" sortable resizable="false" cell-type="key"></app-data-grid-column>
            <app-data-grid-column field="title" caption="Задача" width="280" min-width="160" sortable cell-type="title"></app-data-grid-column>
            <app-data-grid-column field="status" caption="Статус" width="140" sortable groupable cell-type="status"></app-data-grid-column>
            <app-data-grid-column field="priority" caption="Приоритет" width="130" sortable groupable cell-type="priority"></app-data-grid-column>
            <app-data-grid-column field="assigneeId" caption="Исполнитель" width="150" sortable groupable cell-type="assignee"></app-data-grid-column>
            <app-data-grid-column field="dates" caption="Сроки" width="145" sortable cell-type="dates"></app-data-grid-column>
            <app-data-grid-column field="progress" caption="Прогресс" width="140" sortable cell-type="progress"></app-data-grid-column>
            <app-data-grid-column field="tags" caption="Теги" width="170" hidden cell-type="tags"></app-data-grid-column>
          </app-data-grid>
        </div>
      `,
    },
    {
      name: 'Group-First Multi-Level Grouping & Multi-Column Sorting',
      description: 'Grouped columns (status, priority) sort automatically first in precedence order, followed by remaining sort rules (dates:asc)',
      render: () => html`
        <div style="height: 540px; width: 100%; display: flex; flex-direction: column; border: 1px solid var(--border-subtle, #334155); border-radius: var(--radius-lg, 12px); overflow: hidden;">
          <app-data-grid group-by="status,priority" sort-by="priority:desc,dates:asc">
            <app-data-grid-column field="id" caption="Код" width="105" min-width="80" sortable cell-type="key"></app-data-grid-column>
            <app-data-grid-column field="title" caption="Задача" width="280" min-width="160" sortable cell-type="title"></app-data-grid-column>
            <app-data-grid-column field="status" caption="Статус" width="140" sortable groupable cell-type="status"></app-data-grid-column>
            <app-data-grid-column field="priority" caption="Приоритет" width="130" sortable groupable cell-type="priority"></app-data-grid-column>
            <app-data-grid-column field="assigneeId" caption="Исполнитель" width="150" sortable groupable cell-type="assignee"></app-data-grid-column>
            <app-data-grid-column field="dates" caption="Сроки" width="145" sortable cell-type="dates"></app-data-grid-column>
            <app-data-grid-column field="progress" caption="Прогресс" width="140" sortable cell-type="progress"></app-data-grid-column>
          </app-data-grid>
        </div>
      `,
    },
    {
      name: 'Virtual Scroll (1,500 Rows + Grouping)',
      description: 'High-volume virtualized scrolling combined with multi-level grouping and group-first multi-column sorting',
      render: () => html`
        <div style="height: 540px; width: 100%; display: flex; flex-direction: column; border: 1px solid var(--border-subtle, #334155); border-radius: var(--radius-lg, 12px); overflow: hidden;">
          <app-data-grid
            .rows="${VIRTUAL_DEMO_ROWS}"
            virtual
            group-by="status,priority"
            sort-by="dates:asc,id:asc"
          >
            <app-data-grid-column field="id" caption="Код" width="110" min-width="85" sortable cell-type="key"></app-data-grid-column>
            <app-data-grid-column field="title" caption="Задача" width="300" min-width="160" sortable cell-type="title"></app-data-grid-column>
            <app-data-grid-column field="status" caption="Статус" width="140" sortable groupable cell-type="status"></app-data-grid-column>
            <app-data-grid-column field="priority" caption="Приоритет" width="130" sortable groupable cell-type="priority"></app-data-grid-column>
            <app-data-grid-column field="assigneeId" caption="Исполнитель" width="150" sortable groupable cell-type="assignee"></app-data-grid-column>
            <app-data-grid-column field="dates" caption="Сроки" width="145" sortable cell-type="dates"></app-data-grid-column>
            <app-data-grid-column field="progress" caption="Прогресс" width="140" sortable cell-type="progress"></app-data-grid-column>
            <app-data-grid-column field="tags" caption="Теги" width="170" cell-type="tags"></app-data-grid-column>
          </app-data-grid>
        </div>
      `,
    },
    {
      name: 'Compact Grid Mode (High Density)',
      description: 'Compact high-density row layout (30px rows, tighter padding) with group-first multi-column sort indicators',
      render: () => html`
        <div style="height: 540px; width: 100%; display: flex; flex-direction: column; border: 1px solid var(--border-subtle, #334155); border-radius: var(--radius-lg, 12px); overflow: hidden;">
          <app-data-grid
            .rows="${VIRTUAL_DEMO_ROWS}"
            compact
            virtual
            group-by="status,priority"
            sort-by="dates:asc,id:asc"
          >
            <app-data-grid-column field="id" caption="Код" width="105" min-width="80" sortable cell-type="key"></app-data-grid-column>
            <app-data-grid-column field="title" caption="Задача" width="290" min-width="160" sortable cell-type="title"></app-data-grid-column>
            <app-data-grid-column field="status" caption="Статус" width="130" sortable groupable cell-type="status"></app-data-grid-column>
            <app-data-grid-column field="priority" caption="Приоритет" width="125" sortable groupable cell-type="priority"></app-data-grid-column>
            <app-data-grid-column field="assigneeId" caption="Исполнитель" width="140" sortable groupable cell-type="assignee"></app-data-grid-column>
            <app-data-grid-column field="dates" caption="Сроки" width="135" sortable cell-type="dates"></app-data-grid-column>
            <app-data-grid-column field="progress" caption="Прогресс" width="130" sortable cell-type="progress"></app-data-grid-column>
          </app-data-grid>
        </div>
      `,
    },
    {
      name: 'Fixed Row Height, Footer Totals & Kebab Actions',
      description:
        'Demonstrates strictly fixed row-height="52", default sortable/groupable columns, column totals (total-function + show-totals), and built-in rowActions kebab menu',
      render: () => {
        const sampleTotalsRows = VIRTUAL_DEMO_ROWS.slice(0, 12).map((r, idx) => ({
          ...r,
          estimate: (idx + 1) * 4,
          budget: (idx + 1) * 15000,
        }));
        const actions = (row: Record<string, unknown>) => [
          { id: 'open', label: `Открыть ${String(row.id ?? '')}` },
          { id: 'archive', label: 'Архивировать', danger: true },
        ];
        return html`
          <div style="height: 460px; width: 100%; display: flex; flex-direction: column; border: 1px solid var(--border-subtle, #334155); border-radius: var(--radius-lg, 12px); overflow: hidden;">
            <app-data-grid
              .rows="${sampleTotalsRows}"
              .rowActions="${actions}"
              row-height="52"
              .selectable="${false}"
              export-filename="story_totals"
            >
              <app-data-grid-column field="id" caption="Код" width="105" cell-type="key" total-function="count" show-totals></app-data-grid-column>
              <app-data-grid-column field="title" caption="Задача" width="270" cell-type="title"></app-data-grid-column>
              <app-data-grid-column field="status" caption="Статус" width="135" cell-type="status"></app-data-grid-column>
              <app-data-grid-column field="estimate" caption="Часы" width="110" align="right" total-function="avg" show-totals></app-data-grid-column>
              <app-data-grid-column field="budget" caption="Бюджет" width="140" align="right" total-function="sum" show-totals></app-data-grid-column>
              <app-data-grid-column field="_actions" caption="" width="64" align="center" cell-type="actions"></app-data-grid-column>
            </app-data-grid>
          </div>
        `;
      },
    },
  ],
};

export default meta;
