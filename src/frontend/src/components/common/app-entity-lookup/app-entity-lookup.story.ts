import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-entity-lookup';
import '../app-data-grid-column/app-data-grid-column';
import '../app-option/app-option';
import {
  EntityLookupAdapter,
  EntityLookupFilterField,
  EntityLookupItem,
  EntityLookupQueryParams,
  EntityLookupQueryResult,
} from './app-entity-lookup';

const TOTAL_VIRTUAL_RECORDS = 2_500_000;

const CATEGORIES = ['Infrastructure', 'Billing', 'Security', 'Analytics', 'Logistics'] as const;
const STATUSES = ['active', 'pending', 'archived'] as const;
const REGIONS = ['EU-West', 'US-East', 'AP-South', 'RU-Central'] as const;
const NOUNS = [
  'Gateway Cluster',
  'Ledger Partition',
  'Identity Vault',
  'Event Stream',
  'Warehouse Replica',
  'Settlement Node',
  'Audit Pipeline',
  'Telemetry Index',
] as const;

function synthesizeRecord(index: number): EntityLookupItem {
  const padded = String(index).padStart(7, '0');
  const category = CATEGORIES[index % CATEGORIES.length];
  const status = STATUSES[index % STATUSES.length];
  const region = REGIONS[(index * 3) % REGIONS.length];
  const noun = NOUNS[index % NOUNS.length];
  return {
    id: `ent-${index}`,
    code: `ENT-${padded}`,
    name: `${category} ${noun} #${index}`,
    subtitle: `${region} · Status: ${status}`,
    category,
    status,
    region,
    score: ((index * 17) % 100) + 1,
    detailUrl: `#/entities/ENT-${padded}`,
  };
}

function createHighLoadAdapter(opts?: { simulateFlaky?: boolean }): EntityLookupAdapter {
  let failOnce = Boolean(opts?.simulateFlaky);

  const checkAbort = (signal?: AbortSignal) => {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
  };

  const delay = (ms: number, signal?: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const id = window.setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        window.clearTimeout(id);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
    });

  return {
    async getByIds(ids: string[], signal?: AbortSignal): Promise<EntityLookupItem[]> {
      await delay(40, signal);
      return ids
        .map((id) => {
          const num = Number.parseInt(id.replace('ent-', ''), 10);
          return Number.isFinite(num) && num >= 1 && num <= TOTAL_VIRTUAL_RECORDS
            ? synthesizeRecord(num)
            : null;
        })
        .filter((x): x is EntityLookupItem => Boolean(x));
    },

    async query(params: EntityLookupQueryParams): Promise<EntityLookupQueryResult> {
      await delay(140, params.signal);
      checkAbort(params.signal);

      if (failOnce) {
        failOnce = false;
        throw new Error('Simulated 503 Service Unavailable');
      }

      // Special ambiguous code demonstration
      if (params.exactCode && params.exactCode.trim().toUpperCase() === 'DUP-100') {
        return {
          items: [
            { ...synthesizeRecord(100), code: 'DUP-100', name: 'Duplicate Primary Node #100' },
            { ...synthesizeRecord(101), code: 'DUP-100', name: 'Duplicate Standby Node #101' },
          ],
          totalCount: 2,
          page: 1,
          pageSize: params.pageSize,
        };
      }

      // Exact code lookup across 2.5M records in O(1)
      if (params.exactCode) {
        const match = /^ENT-(\d{1,7})$/i.exec(params.exactCode.trim());
        if (match) {
          const num = Number.parseInt(match[1], 10);
          if (num >= 1 && num <= TOTAL_VIRTUAL_RECORDS) {
            return {
              items: [synthesizeRecord(num)],
              totalCount: 1,
              page: 1,
              pageSize: params.pageSize,
            };
          }
        }
        return { items: [], totalCount: 0, page: 1, pageSize: params.pageSize };
      }

      // Deterministic scan window to simulate server-side filtering + sorting on 2.5M rows
      const q = (params.query || '').trim().toLowerCase();
      const catFilter = (params.filters?.category || '').trim().toLowerCase();
      const statusFilter = (params.filters?.status || '').trim().toLowerCase();
      const regionFilter = (params.filters?.region || '').trim().toLowerCase();

      const hasSearchOrFilter = Boolean(q || catFilter || statusFilter || regionFilter);
      const pageSize = Math.max(1, params.pageSize);
      const offset =
        params.paginationMode === 'cursor'
          ? Math.max(0, Number.parseInt(params.cursor || '0', 10) || 0)
          : (Math.max(1, params.page) - 1) * pageSize;

      let matched: EntityLookupItem[] = [];
      let totalMatched = TOTAL_VIRTUAL_RECORDS;

      if (!hasSearchOrFilter && !params.sortField) {
        const end = Math.min(TOTAL_VIRTUAL_RECORDS, offset + pageSize);
        for (let i = offset + 1; i <= end; i++) {
          matched.push(synthesizeRecord(i));
        }
      } else {
        // Sample up to 6,000 synthetic rows from the 2.5M corpus to keep demo responsive
        const pool: EntityLookupItem[] = [];
        const numMatch = /(\d+)/.exec(q);
        if (numMatch) {
          const direct = Number.parseInt(numMatch[1], 10);
          if (direct >= 1 && direct <= TOTAL_VIRTUAL_RECORDS) {
            pool.push(synthesizeRecord(direct));
          }
        }
        for (let i = 1; i <= 6000; i++) {
          const rec = synthesizeRecord(i);
          if (pool.some((p) => p.id === rec.id)) continue;
          if (
            q &&
            !rec.code.toLowerCase().includes(q) &&
            !rec.name.toLowerCase().includes(q)
          ) {
            continue;
          }
          if (catFilter && String(rec.category).toLowerCase() !== catFilter) continue;
          if (statusFilter && String(rec.status).toLowerCase() !== statusFilter) continue;
          if (regionFilter && !String(rec.region).toLowerCase().includes(regionFilter)) continue;
          pool.push(rec);
        }

        if (params.sortField) {
          const dir = params.sortDirection === 'desc' ? -1 : 1;
          const field = params.sortField;
          pool.sort((a, b) => {
            const av = a[field];
            const bv = b[field];
            if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
            return String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true }) * dir;
          });
        }

        totalMatched = pool.length;
        matched = pool.slice(offset, offset + pageSize);
      }

      const nextOffset = offset + pageSize;
      const prevOffset = offset - pageSize;

      return {
        items: matched,
        totalCount: totalMatched,
        page: params.page,
        pageSize,
        hasPrev: offset > 0,
        hasNext: nextOffset < totalMatched,
        prevCursor: offset > 0 ? String(Math.max(0, prevOffset)) : null,
        nextCursor: nextOffset < totalMatched ? String(nextOffset) : null,
      };
    },
  };
}

const HIGH_LOAD_ADAPTER = createHighLoadAdapter();
const FLAKY_ADAPTER = createHighLoadAdapter({ simulateFlaky: true });

const SAMPLE_FILTERS: EntityLookupFilterField[] = [
  {
    key: 'category',
    label: 'Category',
    type: 'select',
    options: CATEGORIES.map((c) => ({ value: c, label: c })),
  },
  {
    key: 'status',
    label: 'Status',
    type: 'select',
    options: STATUSES.map((s) => ({ value: s, label: s })),
  },
  {
    key: 'region',
    label: 'Region',
    type: 'text',
    placeholder: 'EU-West, US-East...',
  },
];

export const meta: ComponentStoryMeta = {
  title: 'Inputs/EntityLookup',
  component: 'app-entity-lookup',
  description:
    'Fault-tolerant, WAI-ARIA accessible lookup combobox with exact-code resolution (Enter / blur), 300ms debounced top-10 dropdown, and a canonical <app-modal> Data Grid in virtual mode: server-side chunk streaming on scroll (no pagination), sorting, and multi-field filtering.',
  category: 'Inputs',
  slotsDoc: {
    '(default)':
      'Accepts declarative <app-option> items (inline static data source) and declarative <app-data-grid-column> definitions for the modal Data Grid.',
  },
  childrenDoc: {
    'app-data-grid-column':
      'Declares modal table columns declaratively (field, caption, width, sortable, align, <template> interpolation).',
    'app-option':
      'Declares static entity items when no remote dataSource adapter is supplied.',
  },
  propsDoc: {
    label: 'Field caption above the combobox',
    placeholder: 'Placeholder text when input is empty',
    mode: 'Selection mode: single | multiple',
    size: 'Control height: sm | md | lg',
    value: 'Selected entity ID in single mode',
    values: 'Selected entity IDs array in multiple mode',
    dataSource: 'Static array, Promise, query function, or { query, getByIds } server adapter',
    columns: 'Programmatic column definitions for the modal Data Grid',
    filters: 'Multi-field filter definitions rendered inside the modal filter bar',
    pageSize:
      'Virtual-grid chunk size: records requested from the data source per scroll load. Effective default is 100 when the page-size attribute is not set (the 25 property default acts as a sentinel)',
    paginationMode: 'Chunk-fetch protocol of the virtual grid: page | cursor',
    debounceMs: 'Debounce interval in ms for inline name substring search (default 300)',
    detailUrlTemplate: 'Declarative URL template for native <a target="_blank"> inspection links (e.g. #/entities/{code})',
    getDetailHref: 'Callback returning entity detail URL for native <a target="_blank">',
    onInspect: 'Callback invoked when inspecting a selected entity',
    clearable: 'Shows inline clear button in single mode',
    disabled: 'Disables interaction',
    readonly: 'Prevents edits while keeping value readable',
    required: 'Marks field as required',
    error: 'Validation error message',
    hint: 'Helper text below the field',
  },
  eventsDoc: {
    change: {
      detail: '{ mode, value, values, selectedItem, selectedItems }',
      description: 'Fired whenever the selected entity or multi-selection changes',
    },
    inspect: {
      detail: '{ entityId, entity }',
      description: 'Fired when the user triggers detail inspection for an entity',
    },
  },
  stories: [
    {
      name: '2.5M Records · Single Mode & Exact Code Match',
      description:
        'Try typing "ENT-000042" or "ENT-1048576" and pressing Enter (or blurring) for instant exact-code resolution, or type "Gateway" for debounced top-10 search, or open the modal Data Grid.',
      render: () => html`
        <div style="max-width: 520px;">
          <app-entity-lookup
            label="Primary Infrastructure Asset (2,500,000 rows)"
            mode="single"
            value="ent-42"
            pagination-mode="page"
            detail-url-template="#/entities/{code}"
            .dataSource="${HIGH_LOAD_ADAPTER}"
            .filters="${SAMPLE_FILTERS}"
            hint="Enter 'ENT-1048576' + Enter/blur for exact code, or type 'Ledger' for top-10 suggestions."
          >
            <app-data-grid-column field="code" caption="Code" width="140" sortable></app-data-grid-column>
            <app-data-grid-column field="name" caption="Entity Name" sortable></app-data-grid-column>
            <app-data-grid-column field="category" caption="Category" width="130" sortable></app-data-grid-column>
            <app-data-grid-column field="region" caption="Region" width="110" sortable></app-data-grid-column>
            <app-data-grid-column field="status" caption="Status" width="100" sortable></app-data-grid-column>
          </app-entity-lookup>
        </div>
      `,
    },
    {
      name: 'Virtual Grid · Cursor Chunk Streaming (Multi-Select)',
      description:
        'The modal Data Grid always runs in virtual mode: batches stream seamlessly on scroll (chunk-fetch protocol: cursor) with row windowing and zero scroll jumps. Space toggles checkboxes; the inspect log records card opens.',
      render: () => html`
        <div style="max-width: 560px;">
          <app-entity-lookup
            label="Virtual Streamed Lookup (cursor chunks)"
            mode="multiple"
            pagination-mode="cursor"
            .values="${['ent-7', 'ent-19']}"
            .dataSource="${HIGH_LOAD_ADAPTER}"
            .filters="${SAMPLE_FILTERS}"
            .onInspect="${(id: string, item: EntityLookupItem) => {
              const target = document.getElementById('lookup-inspect-log');
              if (target) target.textContent = `Inspected: ${item.code} (${id}) — ${item.name}`;
            }}"
            hint="Open the modal: continuous virtualized infinite-scroll loads 100-row batches on scroll; Space toggles checkboxes."
          >
            <app-data-grid-column field="code" caption="Code" width="130" sortable></app-data-grid-column>
            <app-data-grid-column field="name" caption="Name" sortable></app-data-grid-column>
            <app-data-grid-column field="category" caption="Category" width="130" sortable></app-data-grid-column>
            <app-data-grid-column field="score" caption="Score" width="90" align="right" sortable></app-data-grid-column>
          </app-entity-lookup>
          <p id="lookup-inspect-log" style="margin: 0.5rem 0 0; font-size: 0.78rem; color: var(--text-secondary, #94a3b8);"></p>
        </div>
      `,
    },
    {
      name: 'Virtual Grid · Page Chunk Streaming (120-Row Batches)',
      description:
        'Multi-select with removable chips, "Clear all", and page-protocol chunk streaming: each scroll load requests the next 120-row page from the adapter.',
      render: () => html`
        <div style="max-width: 560px;">
          <app-entity-lookup
            label="Linked Services (120-Row Chunks)"
            mode="multiple"
            pagination-mode="page"
            page-size="120"
            .values="${['ent-12', 'ent-45']}"
            .dataSource="${HIGH_LOAD_ADAPTER}"
            .filters="${SAMPLE_FILTERS}"
            hint="Virtual grid without pagination UI: chunks append as you scroll; 120 rows per request."
          >
            <app-data-grid-column field="code" caption="Code" width="130" sortable></app-data-grid-column>
            <app-data-grid-column field="name" caption="Name" sortable></app-data-grid-column>
            <app-data-grid-column field="category" caption="Category" width="130" sortable></app-data-grid-column>
            <app-data-grid-column field="score" caption="Score" width="90" align="right" sortable></app-data-grid-column>
          </app-entity-lookup>
        </div>
      `,
    },
    {
      name: 'Fault Tolerance & Validation States',
      description:
        'First query simulates a transient 503 error with one-click Retry; typing "DUP-100" + Enter demonstrates ambiguous code handling.',
      render: () => html`
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
          <app-entity-lookup
            label="Resilient Adapter (Retry & Ambiguous Code)"
            mode="single"
            .dataSource="${FLAKY_ADAPTER}"
            hint="Type 'DUP-100' + Enter or search any term to test retry recovery."
          ></app-entity-lookup>

          <app-entity-lookup
            label="Validation Error State"
            required
            error="Target entity is required before saving"
            .dataSource="${HIGH_LOAD_ADAPTER}"
          ></app-entity-lookup>

          <app-entity-lookup
            label="Disabled Lookup"
            disabled
            value="ent-12"
            .dataSource="${HIGH_LOAD_ADAPTER}"
          ></app-entity-lookup>
        </div>
      `,
    },
    {
      name: 'Declarative HTML (<app-option> + <app-data-grid-column>)',
      description:
        'Pure declarative markup without JavaScript dataSource props, including custom <template> column interpolation.',
      render: () => html`
        <div style="max-width: 480px;">
          <app-entity-lookup
            label="Declarative Cost Centers"
            mode="single"
            value="cc-101"
            detail-url-template="#/cost-centers/{code}"
          >
            <app-option value="cc-101" code="CC-101" label="Core Engineering" subtitle="R&D · Moscow"></app-option>
            <app-option value="cc-102" code="CC-102" label="Cloud Infrastructure" subtitle="SRE · Frankfurt"></app-option>
            <app-option value="cc-103" code="CC-103" label="Product Design" subtitle="UX · St. Petersburg"></app-option>
            <app-option value="cc-104" code="CC-104" label="Enterprise Billing" subtitle="FinOps · Moscow"></app-option>

            <app-data-grid-column field="code" caption="Cost Code" width="120" sortable></app-data-grid-column>
            <app-data-grid-column field="name" caption="Department" sortable></app-data-grid-column>
            <app-data-grid-column field="subtitle" caption="Location">
              <template>
                <span style="color: var(--text-secondary);">{{value}}</span>
              </template>
            </app-data-grid-column>
          </app-entity-lookup>
        </div>
      `,
    },
  ],
};

export default meta;
