import { LitElement, TemplateResult, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { createRef, ref } from 'lit/directives/ref.js';
import { getTranslation } from '../../../i18n';
import { store } from '../../../state/store';
import { SupportedLang } from '../../../types';
import '../../views/app-data-grid/app-data-grid';
import type {
  AppDataGrid,
  DataGridActiveRowChangeDetail,
  DataGridRowClickDetail,
  DataGridScrollDetail,
  DataGridSelectionChangeDetail,
  DataGridSortChangeDetail,
} from '../../views/app-data-grid/app-data-grid';
import '../app-data-grid-column/app-data-grid-column';
import {
  AppDataGridColumn,
  DataGridCellTemplate,
  DataGridCellType,
} from '../app-data-grid-column/app-data-grid-column';
import { PortalHandle, portalManager } from '../app-modal-portal/app-modal-portal';
import { AppOption, optionsFromElements } from '../app-option/app-option';
import {
  iconAlertTriangle,
  iconArrowUpRight,
  iconCheck,
  iconFilter,
  iconRefreshCw,
  iconSearch,
  iconTable,
  iconX,
} from '../icons';
import '../app-button/app-button';
import '../app-modal/app-modal';
import portalStyles from './app-entity-lookup-portal.css';
import styles from './app-entity-lookup.css';

export type EntityLookupMode = 'single' | 'multiple';
export type EntityLookupSize = 'sm' | 'md' | 'lg';
export type EntityLookupPaginationMode = 'page' | 'cursor';

export interface EntityLookupItem {
  id: string;
  code: string;
  name: string;
  subtitle?: string;
  detailUrl?: string;
  [key: string]: unknown;
}

export interface EntityLookupColumn {
  field: string;
  caption: string;
  width?: number;
  minWidth?: number;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  hidden?: boolean;
  cellType?: DataGridCellType;
  template?: DataGridCellTemplate;
}

export interface EntityLookupFilterField {
  key: string;
  label: string;
  type?: 'text' | 'select';
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
}

export interface EntityLookupQueryParams {
  query?: string;
  exactCode?: string;
  filters?: Record<string, string>;
  sortField?: string;
  sortDirection?: 'asc' | 'desc';
  paginationMode: EntityLookupPaginationMode;
  page: number;
  cursor?: string | null;
  pageSize: number;
  signal?: AbortSignal;
}

export interface EntityLookupQueryResult<T extends EntityLookupItem = EntityLookupItem> {
  items: T[];
  totalCount?: number;
  page?: number;
  pageSize?: number;
  nextCursor?: string | null;
  prevCursor?: string | null;
  hasNext?: boolean;
  hasPrev?: boolean;
}

export interface EntityLookupAdapter<T extends EntityLookupItem = EntityLookupItem> {
  query(params: EntityLookupQueryParams): EntityLookupQueryResult<T> | Promise<EntityLookupQueryResult<T>>;
  getByIds?(ids: string[], signal?: AbortSignal): T[] | Promise<T[]>;
}

export type EntityLookupDataSource<T extends EntityLookupItem = EntityLookupItem> =
  | T[]
  | Promise<T[]>
  | ((params: EntityLookupQueryParams) => EntityLookupQueryResult<T> | Promise<EntityLookupQueryResult<T>>)
  | EntityLookupAdapter<T>;

export interface EntityLookupChangeDetail {
  mode: EntityLookupMode;
  value: string;
  values: string[];
  selectedItem: EntityLookupItem | null;
  selectedItems: EntityLookupItem[];
}

export interface EntityLookupInspectDetail {
  entityId: string;
  entity: EntityLookupItem;
}

const DROPDOWN_TOP_LIMIT = 10;

let lookupSeq = 0;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getNestedValue(row: Record<string, unknown>, path: string): unknown {
  if (!path) return undefined;
  if (path in row) return row[path];
  return path.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, row);
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (typeof err === 'object' && err !== null && (err as { name?: string }).name === 'AbortError')
  );
}

@customElement('app-entity-lookup')
export class AppEntityLookup extends LitElement {
  @property({ type: String }) label: string = '';
  @property({ type: String }) placeholder: string = '';
  @property({ type: String }) mode: EntityLookupMode = 'single';
  @property({ type: String }) size: EntityLookupSize = 'md';
  @property({ type: String }) value: string = '';
  @property({ type: Array }) values: string[] = [];
  @property({ type: Array, attribute: false }) selectedItems: EntityLookupItem[] = [];

  @property({
    type: Object,
    converter: {
      fromAttribute(raw: string | null) {
        if (!raw) return undefined;
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : undefined;
        } catch {
          return undefined;
        }
      },
    },
  })
  dataSource?: EntityLookupDataSource;

  @property({ type: Array }) columns: EntityLookupColumn[] = [];
  @property({ type: Array }) filters: EntityLookupFilterField[] = [];
  @property({ type: Number, attribute: 'page-size' }) pageSize: number = 25;
  /** Chunk-fetch protocol of the virtual grid: 'page' increments page numbers, 'cursor' follows nextCursor */
  @property({ type: String, attribute: 'pagination-mode' }) paginationMode: EntityLookupPaginationMode = 'page';
  @property({ type: Number, attribute: 'debounce-ms' }) debounceMs: number = 300;
  @property({ type: String, attribute: 'detail-url-template' }) detailUrlTemplate: string = '';
  @property({ type: Object, attribute: false }) getDetailHref?: (entity: EntityLookupItem) => string | undefined;
  @property({ type: Object, attribute: false }) onInspect?: (entityId: string, entity: EntityLookupItem) => void;

  @property({ type: Boolean }) disabled: boolean = false;
  @property({ type: Boolean }) required: boolean = false;
  @property({ type: Boolean }) readonly: boolean = false;
  @property({ type: Boolean }) clearable: boolean = true;
  @property({ type: String }) error: string = '';
  @property({ type: String }) hint: string = '';

  @state() private currentLang: SupportedLang = store.customization.language;
  @state() private internalSelected: EntityLookupItem[] = [];
  @state() private slottedColumns: EntityLookupColumn[] = [];
  @state() private declarativeItems: EntityLookupItem[] = [];
  @state() private resolvedArraySource: EntityLookupItem[] | null = null;

  // Inline combobox state
  @state() private inputValue: string = '';
  @state() private inputFocused: boolean = false;
  @state() private isResolvingCode: boolean = false;
  @state() private inlineStatusMessage: string = '';
  @state() private inlineStatusKind: 'info' | 'warning' | 'error' = 'info';
  @state() private liveAnnouncement: string = '';

  // Inline dropdown state
  @state() private dropdownOpen: boolean = false;
  @state() private dropdownLoading: boolean = false;
  @state() private dropdownError: string = '';
  @state() private dropdownItems: EntityLookupItem[] = [];
  @state() private dropdownTotalCount?: number;
  @state() private dropdownActiveIndex: number = -1;
  @state() private panelLeft: number = 0;
  @state() private panelWidth: number = 360;
  @state() private panelTop: number | null = null;
  @state() private panelBottom: number | null = null;
  @state() private panelMaxHeight: number = 320;

  // Modal Data Grid state (backed by existing <app-data-grid>)
  @state() private modalOpen: boolean = false;
  @state() private modalLoading: boolean = false;
  @state() private modalLoadingMore: boolean = false;
  @state() private modalError: string = '';
  @state() private modalRows: EntityLookupItem[] = [];
  @state() private modalTotalCount?: number;
  @state() private modalPage: number = 1;
  @state() private modalPageSize: number = 25;
  @state() private modalCursor: string | null = null;
  @state() private modalNextCursor: string | null = null;
  @state() private modalHasNext: boolean = false;
  private modalCursorHistory: Array<string | null> = [];
  @state() private modalSearchQuery: string = '';
  @state() private modalFilterValues: Record<string, string> = {};
  @state() private modalSortField: string = '';
  @state() private modalSortDirection: 'asc' | 'desc' = 'asc';
  @state() private modalActiveRowIndex: number = -1;
  @state() private modalDraftSelected: Map<string, EntityLookupItem> = new Map();

  private readonly instanceId = ++lookupSeq;
  private readonly inputId = `entity-lookup-input-${this.instanceId}`;
  private readonly labelId = `entity-lookup-label-${this.instanceId}`;
  private readonly listboxId = `entity-lookup-listbox-${this.instanceId}`;
  private readonly feedbackId = `entity-lookup-feedback-${this.instanceId}`;

  private inputRef = createRef<HTMLInputElement>();
  private controlRef = createRef<HTMLDivElement>();
  private dropdownListRef = createRef<HTMLDivElement>();
  private modalSearchInputRef = createRef<HTMLInputElement>();
  private modalDataGridRef = createRef<AppDataGrid>();
  private modalElementRef = createRef<HTMLElement>();

  private dropdownPortal: PortalHandle | null = null;
  private unsubscribe?: () => void;

  private debounceTimer: number | null = null;
  private modalDebounceTimer: number | null = null;
  private dropdownAbort: AbortController | null = null;
  private codeAbort: AbortController | null = null;
  private modalAbort: AbortController | null = null;
  private hydrateAbort: AbortController | null = null;
  private dropdownRequestSeq = 0;
  private codeRequestSeq = 0;
  private modalRequestSeq = 0;
  private hydrateSeq = 0;

  private inputTextDirty = false;
  private suppressBlurResolution = false;
  private lastDropdownQuery = '';
  private loadedArraySourceRef: unknown = undefined;
  private lastFailedAppend = false;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.currentLang = store.customization.language;
    this.modalPageSize = this.effectiveInitialPageSize;
    this.unsubscribe = store.subscribe(() => {
      this.currentLang = store.customization.language;
    });
    this.addEventListener('column-change', this.handleColumnChange);
    window.addEventListener('resize', this.handleWindowReposition);
    window.addEventListener('scroll', this.handleWindowScroll, { capture: true, passive: true });
    window.addEventListener('keydown', this.handleModalKeyDown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
    this.removeEventListener('column-change', this.handleColumnChange);
    window.removeEventListener('resize', this.handleWindowReposition);
    window.removeEventListener('scroll', this.handleWindowScroll, { capture: true });
    window.removeEventListener('keydown', this.handleModalKeyDown);
    this.clearTimersAndAborts();
    this.closeDropdownPortal();
  }

  private get effectiveInitialPageSize(): number {
    if (this.pageSize > 0 && (this.pageSize !== 25 || this.hasAttribute('page-size'))) {
      return this.pageSize;
    }
    // default virtual-grid chunk size
    return 100;
  }

  private get effectiveDebounceMs(): number {
    return Number.isFinite(this.debounceMs) ? Math.max(0, this.debounceMs) : 300;
  }

  private clearInlineDebounceTimer() {
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  private clearModalDebounceTimer() {
    if (this.modalDebounceTimer !== null) {
      window.clearTimeout(this.modalDebounceTimer);
      this.modalDebounceTimer = null;
    }
  }

  private clearTimersAndAborts() {
    this.clearInlineDebounceTimer();
    this.clearModalDebounceTimer();
    this.dropdownAbort?.abort();
    this.codeAbort?.abort();
    this.modalAbort?.abort();
    this.hydrateAbort?.abort();
  }

  private handleColumnChange = (e: Event) => {
    // Колонки модалки рендерятся в shadow DOM самого lookup'а и диспатчат column-change
    // при каждом своём обновлении. Реагировать нужно только на декларативные колонки
    // из light DOM — иначе «событие → новый массив @state → рендер → колонки → событие»
    // зацикливает рендер (когда модалка закрыта и её дерево внутри shadow DOM).
    const origin = e.composedPath()[0];
    if (!(origin instanceof Element) || !this.contains(origin)) return;
    this.readDeclarativeChildren();
  };

  private handleSlotChange = () => {
    this.readDeclarativeChildren();
  };

  private readDeclarativeChildren() {
    const slot = this.shadowRoot?.querySelector('slot') as HTMLSlotElement | null;
    const assigned = slot ? (slot.assignedElements({ flatten: true }) as HTMLElement[]) : [];

    const cols = assigned
      .filter((el): el is AppDataGridColumn => el instanceof AppDataGridColumn)
      .map((col) => ({
        field: col.field,
        caption: col.getEffectiveCaption(),
        width: col.width,
        minWidth: col.minWidth,
        sortable: col.sortable,
        align: col.align,
        hidden: col.getEffectiveHidden(),
        cellType: col.cellType,
        template: col.getEffectiveTemplate(),
      }))
      .filter((col) => col.field && !col.hidden);
    // Переназначение @state новым массивом запускает рендер; без проверки равенства
    // каждое column-change-событие дёргало лишний цикл рендера.
    const sameCols =
      cols.length === this.slottedColumns.length &&
      cols.every((c, i) => {
        const p = this.slottedColumns[i];
        return (
          p !== undefined &&
          c.field === p.field &&
          c.caption === p.caption &&
          c.width === p.width &&
          c.minWidth === p.minWidth &&
          c.sortable === p.sortable &&
          c.align === p.align &&
          c.hidden === p.hidden &&
          c.cellType === p.cellType &&
          c.template === p.template
        );
      });
    if (!sameCols) this.slottedColumns = cols;

    const opts = optionsFromElements(
      assigned.filter((el): el is AppOption => el instanceof AppOption)
    );
    const items = opts.map((opt) => ({
      id: opt.value,
      code: opt.code || opt.value,
      name: opt.label,
      subtitle: opt.subtitle || opt.description,
    }));
    const sameItems =
      items.length === this.declarativeItems.length &&
      items.every((it, i) => {
        const p = this.declarativeItems[i];
        return (
          p !== undefined &&
          it.id === p.id &&
          it.code === p.code &&
          it.name === p.name &&
          it.subtitle === p.subtitle
        );
      });
    if (!sameItems) this.declarativeItems = items;
  }

  protected willUpdate(changed: Map<string, unknown>) {
    if (changed.has('pageSize') && !this.modalOpen) {
      this.modalPageSize = this.effectiveInitialPageSize;
    }

    if (changed.has('dataSource') && this.dataSource !== this.loadedArraySourceRef) {
      this.loadedArraySourceRef = this.dataSource;
      this.resolvedArraySource = null;
      if (this.dataSource instanceof Promise) {
        void this.resolvePromiseDataSource(this.dataSource);
      } else if (Array.isArray(this.dataSource)) {
        this.resolvedArraySource = this.dataSource;
      }
    }

    if (changed.has('selectedItems') && Array.isArray(this.selectedItems)) {
      this.internalSelected = [...this.selectedItems];
      this.syncSingleInputFromSelection();
    } else if (
      changed.has('value') ||
      changed.has('values') ||
      changed.has('mode') ||
      changed.has('dataSource') ||
      changed.has('declarativeItems') ||
      changed.has('resolvedArraySource')
    ) {
      this.syncSelectionFromValueProps();
    }
  }

  private async resolvePromiseDataSource(promise: Promise<EntityLookupItem[]>) {
    try {
      const items = await promise;
      if (this.dataSource === promise && Array.isArray(items)) {
        this.resolvedArraySource = items;
      }
    } catch {
      // handled cleanly during query calls
    }
  }

  private syncSingleInputFromSelection() {
    if (this.mode === 'single' && !this.inputTextDirty) {
      this.inputValue = this.internalSelected[0]?.name ?? '';
    } else if (this.mode === 'multiple' && !this.inputTextDirty) {
      this.inputValue = '';
    }
  }

  private syncSelectionFromValueProps() {
    const targetIds =
      this.mode === 'single'
        ? this.value
          ? [this.value]
          : []
        : Array.isArray(this.values)
        ? this.values.filter(Boolean)
        : [];

    if (targetIds.length === 0) {
      if (this.internalSelected.length > 0 && (this.value === '' || this.mode === 'multiple')) {
        this.internalSelected = [];
        this.syncSingleInputFromSelection();
      }
      return;
    }

    const knownMap = new Map<string, EntityLookupItem>();
    for (const item of this.internalSelected) knownMap.set(item.id, item);
    for (const item of this.selectedItems) knownMap.set(item.id, item);
    for (const item of this.getStaticPool()) knownMap.set(item.id, item);

    const matched: EntityLookupItem[] = [];
    const missingIds: string[] = [];
    for (const id of targetIds) {
      const found = knownMap.get(id);
      if (found) matched.push(found);
      else missingIds.push(id);
    }

    if (missingIds.length === 0) {
      this.internalSelected = matched;
      this.syncSingleInputFromSelection();
      return;
    }

    void this.hydrateByIds(targetIds, matched);
  }

  private async hydrateByIds(targetIds: string[], partialMatched: EntityLookupItem[]) {
    const seq = ++this.hydrateSeq;
    this.hydrateAbort?.abort();
    const controller = new AbortController();
    this.hydrateAbort = controller;

    const adapter = this.dataSource;
    if (adapter && typeof adapter === 'object' && 'getByIds' in adapter && typeof adapter.getByIds === 'function') {
      try {
        const fetched = await adapter.getByIds(targetIds, controller.signal);
        if (seq !== this.hydrateSeq || controller.signal.aborted) return;
        const map = new Map<string, EntityLookupItem>();
        for (const item of partialMatched) map.set(item.id, item);
        for (const item of fetched) map.set(item.id, item);
        this.internalSelected = targetIds
          .map((id) => map.get(id))
          .filter((item): item is EntityLookupItem => Boolean(item));
        this.syncSingleInputFromSelection();
      } catch (err) {
        if (!isAbortError(err)) {
          this.internalSelected = partialMatched;
          this.syncSingleInputFromSelection();
        }
      }
    } else {
      this.internalSelected = partialMatched;
      this.syncSingleInputFromSelection();
    }
  }

  private getStaticPool(): EntityLookupItem[] {
    const base = this.resolvedArraySource ?? [];
    if (this.declarativeItems.length === 0) return base;
    if (base.length === 0) return this.declarativeItems;
    const seen = new Set(base.map((i) => i.id));
    return [...base, ...this.declarativeItems.filter((i) => !seen.has(i.id))];
  }

  private async executeQuery(params: EntityLookupQueryParams): Promise<EntityLookupQueryResult> {
    const source = this.dataSource;
    if (typeof source === 'function') {
      return await source(params);
    }
    if (source && typeof source === 'object' && !Array.isArray(source) && !(source instanceof Promise) && 'query' in source) {
      return await source.query(params);
    }
    if (source instanceof Promise && this.resolvedArraySource === null) {
      const loaded = await source;
      this.resolvedArraySource = loaded;
    }

    const pool = this.getStaticPool();
    let filtered = [...pool];

    if (params.exactCode) {
      const target = params.exactCode.trim().toLowerCase();
      filtered = filtered.filter((item) => item.code.trim().toLowerCase() === target);
    } else if (params.query) {
      const q = params.query.trim().toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.code.toLowerCase().includes(q) ||
          (item.subtitle ? item.subtitle.toLowerCase().includes(q) : false)
      );
      filtered.sort((a, b) => {
        const aExact = a.name.toLowerCase().startsWith(q) || a.code.toLowerCase().startsWith(q) ? 0 : 1;
        const bExact = b.name.toLowerCase().startsWith(q) || b.code.toLowerCase().startsWith(q) ? 0 : 1;
        return aExact - bExact;
      });
    }

    if (params.filters) {
      for (const [key, rawVal] of Object.entries(params.filters)) {
        const val = rawVal.trim().toLowerCase();
        if (!val) continue;
        filtered = filtered.filter((item) => {
          const fieldVal = getNestedValue(item, key);
          return String(fieldVal ?? '').toLowerCase().includes(val);
        });
      }
    }

    if (params.sortField) {
      const dir = params.sortDirection === 'desc' ? -1 : 1;
      const field = params.sortField;
      filtered.sort((a, b) => {
        const av = getNestedValue(a, field);
        const bv = getNestedValue(b, field);
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        return String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true }) * dir;
      });
    }

    const totalCount = filtered.length;
    const pageSize = Math.max(1, params.pageSize);
    if (params.paginationMode === 'cursor') {
      const offset = params.cursor ? Math.max(0, Number.parseInt(params.cursor, 10) || 0) : 0;
      const slice = filtered.slice(offset, offset + pageSize);
      const nextOffset = offset + pageSize;
      const prevOffset = offset - pageSize;
      return {
        items: slice,
        totalCount,
        pageSize,
        hasPrev: offset > 0,
        hasNext: nextOffset < totalCount,
        prevCursor: offset > 0 ? String(Math.max(0, prevOffset)) : null,
        nextCursor: nextOffset < totalCount ? String(nextOffset) : null,
      };
    }

    const page = Math.max(1, params.page);
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      totalCount,
      page,
      pageSize,
      hasPrev: page > 1,
      hasNext: start + pageSize < totalCount,
    };
  }

  private getEffectiveColumns(): EntityLookupColumn[] {
    if (this.slottedColumns.length > 0) {
      return this.slottedColumns;
    }
    if (this.columns.length > 0) {
      return this.columns.filter((c) => !c.hidden);
    }
    const t = getTranslation(this.currentLang);
    return [
      { field: 'code', caption: t.entityLookup.colCode, width: 150, sortable: true, cellType: 'key' },
      { field: 'name', caption: t.entityLookup.colName, width: 260, sortable: true },
      { field: 'subtitle', caption: t.entityLookup.colSubtitle, width: 260, sortable: false },
    ];
  }

  private resolveDetailHref(entity: EntityLookupItem): string | undefined {
    if (this.getDetailHref) {
      const url = this.getDetailHref(entity);
      if (url) return url;
    }
    if (entity.detailUrl) return entity.detailUrl;
    if (this.detailUrlTemplate) {
      return this.detailUrlTemplate
        .replace(/\{\{\s*id\s*\}\}|\{id\}/g, encodeURIComponent(entity.id))
        .replace(/\{\{\s*code\s*\}\}|\{code\}/g, encodeURIComponent(entity.code));
    }
    return undefined;
  }

  private canInspectEntity(entity: EntityLookupItem): boolean {
    return Boolean(this.resolveDetailHref(entity) || this.onInspect);
  }

  private triggerInspectCallback(entity: EntityLookupItem) {
    this.onInspect?.(entity.id, entity);
    this.dispatchEvent(
      new CustomEvent<EntityLookupInspectDetail>('inspect', {
        detail: { entityId: entity.id, entity },
        bubbles: true,
        composed: true,
      })
    );
  }

  private isEntitySelected(id: string): boolean {
    return this.internalSelected.some((item) => item.id === id);
  }

  private commitSelection(nextItems: EntityLookupItem[]) {
    const t = getTranslation(this.currentLang);
    this.internalSelected = nextItems;
    this.inputTextDirty = false;
    this.inlineStatusMessage = '';

    if (this.mode === 'single') {
      const first = nextItems[0] ?? null;
      this.value = first?.id ?? '';
      this.values = first ? [first.id] : [];
      this.inputValue = first?.name ?? '';
      this.liveAnnouncement = first
        ? t.entityLookup.a11yResolved(first.code, first.name)
        : t.entityLookup.a11yCleared;
    } else {
      this.values = nextItems.map((i) => i.id);
      this.value = this.values[0] ?? '';
      this.inputValue = '';
      this.liveAnnouncement =
        nextItems.length === 0
          ? t.entityLookup.a11yCleared
          : t.entityLookup.selectedCount(nextItems.length);
    }

    this.dispatchEvent(
      new CustomEvent<EntityLookupChangeDetail>('change', {
        detail: {
          mode: this.mode,
          value: this.mode === 'single' ? this.value : '',
          values: [...this.values],
          selectedItem: this.mode === 'single' ? nextItems[0] ?? null : null,
          selectedItems: [...nextItems],
        },
        bubbles: true,
        composed: true,
      })
    );
  }

  private selectEntity(entity: EntityLookupItem, options?: { fromDropdown?: boolean }) {
    if (this.disabled || this.readonly) return;
    if (this.mode === 'single') {
      this.commitSelection([entity]);
      if (options?.fromDropdown) {
        this.closeDropdown(true);
      }
    } else {
      const exists = this.isEntitySelected(entity.id);
      const next = exists
        ? this.internalSelected.filter((i) => i.id !== entity.id)
        : [...this.internalSelected, entity];
      this.commitSelection(next);
      if (options?.fromDropdown) {
        this.closeDropdown(true);
      }
    }
  }

  private removeSelectedChip(entity: EntityLookupItem) {
    if (this.disabled || this.readonly) return;
    const t = getTranslation(this.currentLang);
    const next = this.internalSelected.filter((i) => i.id !== entity.id);
    this.commitSelection(next);
    this.liveAnnouncement = t.entityLookup.a11yRemoved(entity.name);
    this.focusInput();
  }

  private clearAllSelections() {
    if (this.disabled || this.readonly) return;
    this.clearInlineDebounceTimer();
    this.dropdownAbort?.abort();
    this.inputValue = '';
    this.inputTextDirty = false;
    this.inlineStatusMessage = '';
    this.closeDropdown(false);
    this.commitSelection([]);
    this.focusInput();
  }

  private focusInput() {
    requestAnimationFrame(() => {
      this.inputRef.value?.focus();
    });
  }

  // ==========================
  // Inline Combobox & Debounce
  // ==========================

  private handleInputFocus = () => {
    this.inputFocused = true;
  };

  private handleInputBlur = (e: FocusEvent) => {
    this.inputFocused = false;
    if (this.suppressBlurResolution) {
      this.suppressBlurResolution = false;
      return;
    }
    const related = e.relatedTarget as Node | null;
    if (related && (this.shadowRoot?.contains(related) || this.contains(related))) {
      return;
    }
    if (this.modalOpen) return;

    const trimmed = this.inputValue.trim();
    if (this.inputTextDirty && trimmed.length > 0) {
      this.clearInlineDebounceTimer();
      this.dropdownAbort?.abort();
      void this.resolveExactCode(trimmed, { fromBlur: true });
      return;
    }

    if (this.mode === 'single' && this.inputTextDirty && trimmed.length === 0 && this.internalSelected[0]) {
      this.inputTextDirty = false;
      this.inputValue = this.internalSelected[0].name;
    }
    this.clearInlineDebounceTimer();
    this.closeDropdown(false);
  };

  private handleInputChange = (e: Event) => {
    if (this.disabled || this.readonly) return;
    const value = (e.target as HTMLInputElement).value;
    this.inputValue = value;
    this.inputTextDirty = true;
    this.inlineStatusMessage = '';

    this.clearInlineDebounceTimer();
    this.dropdownRequestSeq += 1;
    this.dropdownAbort?.abort();

    const trimmed = value.trim();
    if (!trimmed) {
      this.dropdownLoading = false;
      this.closeDropdown(false);
      return;
    }

    if (
      this.dropdownOpen &&
      !this.dropdownLoading &&
      !this.dropdownError &&
      this.lastDropdownQuery === trimmed
    ) {
      return;
    }

    const delay = this.effectiveDebounceMs;
    this.debounceTimer = window.setTimeout(() => {
      this.debounceTimer = null;
      void this.fetchDropdownResults(trimmed);
    }, delay);
  };

  private handleInputKeyDown = (e: KeyboardEvent) => {
    if (this.disabled || this.readonly) return;

    if (e.key === 'Escape') {
      if (this.dropdownOpen) {
        e.preventDefault();
        e.stopPropagation();
        this.closeDropdown(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!this.dropdownOpen) {
        const q = this.inputValue.trim();
        this.clearInlineDebounceTimer();
        if (this.dropdownItems.length > 0 && this.lastDropdownQuery === q) {
          this.openDropdown();
          this.dropdownActiveIndex = 0;
          this.scrollActiveDropdownIntoView();
        } else {
          void this.fetchDropdownResults(q, { selectFirstOnOpen: true });
        }
        return;
      }
      if (this.dropdownItems.length > 0) {
        this.dropdownActiveIndex = (this.dropdownActiveIndex + 1) % this.dropdownItems.length;
        this.scrollActiveDropdownIntoView();
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      if (!this.dropdownOpen || this.dropdownItems.length === 0) return;
      e.preventDefault();
      this.dropdownActiveIndex =
        this.dropdownActiveIndex <= 0
          ? this.dropdownItems.length - 1
          : this.dropdownActiveIndex - 1;
      this.scrollActiveDropdownIntoView();
      return;
    }

    if (e.key === 'Home' && this.dropdownOpen && this.dropdownItems.length > 0) {
      e.preventDefault();
      this.dropdownActiveIndex = 0;
      this.scrollActiveDropdownIntoView();
      return;
    }

    if (e.key === 'End' && this.dropdownOpen && this.dropdownItems.length > 0) {
      e.preventDefault();
      this.dropdownActiveIndex = this.dropdownItems.length - 1;
      this.scrollActiveDropdownIntoView();
      return;
    }

    if (e.key === 'Enter') {
      if (this.dropdownOpen && this.dropdownActiveIndex >= 0 && this.dropdownItems[this.dropdownActiveIndex]) {
        e.preventDefault();
        this.selectEntity(this.dropdownItems[this.dropdownActiveIndex], { fromDropdown: true });
        return;
      }

      const trimmed = this.inputValue.trim();
      if (trimmed.length > 0) {
        e.preventDefault();
        if (this.debounceTimer !== null) {
          window.clearTimeout(this.debounceTimer);
          this.debounceTimer = null;
        }
        void this.resolveExactCode(trimmed, { fromBlur: false });
      }
    }
  };

  private async resolveExactCode(codeText: string, opts: { fromBlur: boolean }) {
    const t = getTranslation(this.currentLang);
    const seq = ++this.codeRequestSeq;
    this.codeAbort?.abort();
    const controller = new AbortController();
    this.codeAbort = controller;

    this.isResolvingCode = true;
    this.inlineStatusMessage = '';

    try {
      const res = await this.executeQuery({
        exactCode: codeText,
        paginationMode: 'page',
        page: 1,
        pageSize: DROPDOWN_TOP_LIMIT,
        signal: controller.signal,
      });

      if (seq !== this.codeRequestSeq || controller.signal.aborted) return;

      const normalized = codeText.toLowerCase();
      const exactMatches = res.items.filter(
        (item) => item.code.trim().toLowerCase() === normalized
      );
      const candidates = exactMatches.length > 0 ? exactMatches : res.items;

      if (candidates.length === 1) {
        this.selectEntity(candidates[0], { fromDropdown: false });
        this.closeDropdown(false);
        return;
      }

      if (candidates.length > 1) {
        this.inlineStatusKind = 'warning';
        this.inlineStatusMessage = t.entityLookup.exactCodeAmbiguous(codeText, candidates.length);
        this.liveAnnouncement = this.inlineStatusMessage;
        this.dropdownItems = candidates.slice(0, DROPDOWN_TOP_LIMIT);
        this.dropdownTotalCount = res.totalCount ?? candidates.length;
        this.dropdownError = '';
        this.dropdownLoading = false;
        this.dropdownActiveIndex = 0;
        if (!opts.fromBlur) {
          this.openDropdown();
        }
        return;
      }

      this.inlineStatusKind = 'warning';
      this.inlineStatusMessage = t.entityLookup.exactCodeNotFound(codeText);
      this.liveAnnouncement = this.inlineStatusMessage;
      if (opts.fromBlur) {
        this.closeDropdown(false);
      }
    } catch (err) {
      if (isAbortError(err) || seq !== this.codeRequestSeq) return;
      this.inlineStatusKind = 'error';
      this.inlineStatusMessage = t.entityLookup.errorGeneric;
      this.liveAnnouncement = this.inlineStatusMessage;
    } finally {
      if (seq === this.codeRequestSeq) {
        this.isResolvingCode = false;
      }
    }
  }

  private async fetchDropdownResults(query: string, opts?: { selectFirstOnOpen?: boolean }) {
    const t = getTranslation(this.currentLang);
    const seq = ++this.dropdownRequestSeq;
    this.dropdownAbort?.abort();
    const controller = new AbortController();
    this.dropdownAbort = controller;

    this.lastDropdownQuery = query;
    this.dropdownLoading = true;
    this.dropdownError = '';
    this.dropdownActiveIndex = -1;
    this.openDropdown();

    try {
      const res = await this.executeQuery({
        query: query || undefined,
        paginationMode: 'page',
        page: 1,
        pageSize: DROPDOWN_TOP_LIMIT,
        signal: controller.signal,
      });

      if (seq !== this.dropdownRequestSeq || controller.signal.aborted) return;

      this.dropdownItems = res.items.slice(0, DROPDOWN_TOP_LIMIT);
      this.dropdownTotalCount = res.totalCount;
      this.dropdownLoading = false;
      this.dropdownError = '';
      this.dropdownActiveIndex =
        opts?.selectFirstOnOpen && this.dropdownItems.length > 0 ? 0 : -1;
      this.liveAnnouncement = t.entityLookup.a11yLoadedCount(this.dropdownItems.length);
    } catch (err) {
      if (isAbortError(err) || seq !== this.dropdownRequestSeq) return;
      this.dropdownLoading = false;
      this.dropdownItems = [];
      this.dropdownError = t.entityLookup.errorGeneric;
    }
  }

  private openDropdown() {
    if (this.disabled || this.readonly || this.modalOpen) return;
    this.updateDropdownPosition();
    this.dropdownOpen = true;
  }

  private closeDropdown(restoreFocus = false) {
    this.dropdownOpen = false;
    this.dropdownActiveIndex = -1;
    this.closeDropdownPortal();
    if (restoreFocus) {
      this.focusInput();
    }
  }

  private closeDropdownPortal() {
    if (this.dropdownPortal) {
      this.dropdownPortal.close();
      this.dropdownPortal = null;
    }
  }

  private scrollActiveDropdownIntoView() {
    requestAnimationFrame(() => {
      const list = this.dropdownListRef.value;
      if (!list || this.dropdownActiveIndex < 0) return;
      const row = list.querySelector(`[data-option-index="${this.dropdownActiveIndex}"]`) as HTMLElement | null;
      row?.scrollIntoView({ block: 'nearest' });
    });
  }

  private handleWindowReposition = () => {
    if (this.dropdownOpen) {
      this.updateDropdownPosition();
    }
  };

  private handleWindowScroll = (e: Event) => {
    if (!this.dropdownOpen) return;
    const list = this.dropdownListRef.value;
    if (list && e.composedPath().includes(list)) return;
    this.updateDropdownPosition();
  };

  private updateDropdownPosition() {
    const control =
      this.controlRef.value ||
      (this.shadowRoot?.querySelector('.lookup-control') as HTMLElement | null);
    if (!control) return;
    const rect = control.getBoundingClientRect();
    const desiredWidth = Math.max(rect.width, Math.min(460, window.innerWidth - 16));
    const width = Math.min(desiredWidth, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;

    this.panelLeft = left;
    this.panelWidth = width;
    if (spaceBelow >= 180 || spaceBelow >= spaceAbove) {
      this.panelTop = rect.bottom + 4;
      this.panelBottom = null;
      this.panelMaxHeight = Math.max(150, Math.min(340, spaceBelow));
    } else {
      this.panelTop = null;
      this.panelBottom = window.innerHeight - rect.top + 4;
      this.panelMaxHeight = Math.max(150, Math.min(340, spaceAbove));
    }
  }

  // =============================================
  // Modal Data Grid (reusing existing <app-data-grid>)
  // =============================================

  private openModal() {
    if (this.disabled || this.readonly) return;
    this.clearInlineDebounceTimer();
    this.clearModalDebounceTimer();
    this.dropdownAbort?.abort();
    this.closeDropdown(false);
    this.modalOpen = true;
    this.modalPageSize = this.effectiveInitialPageSize;
    this.modalPage = 1;
    this.modalCursor = null;
    this.modalCursorHistory = [];
    this.modalNextCursor = null;
    this.modalRows = [];
    this.modalLoadingMore = false;
    this.lastFailedAppend = false;
    this.modalActiveRowIndex = -1;
    this.modalSearchQuery = this.inputTextDirty ? this.inputValue.trim() : '';
    this.modalFilterValues = {};
    this.modalDraftSelected = new Map(this.internalSelected.map((item) => [item.id, item]));

    void this.fetchModalRows({ append: false, resetScroll: true });

    // В реальном Chromium кадр rAF может наступить раньше применения .is-open в
    // портале (visibility), и focus() молча fails — фокус оставался на BODY.
    // Ретраим по кадрам, пока поле поиска действительно не получит фокус.
    requestAnimationFrame(() => this.focusModalSearchWhenVisible());
  }

  /**
   * Фокус поля поиска модалки с ретраями: если портал ещё не применил видимость,
   * focus() проходит молча — проверяем :focus и повторяем на следующем кадре.
   */
  private focusModalSearchWhenVisible(attempt = 0): void {
    if (!this.modalOpen) return;
    const input = this.modalSearchInputRef.value;
    if (!input) return;
    input.focus();
    if (!input.matches(':focus') && attempt < 12) {
      requestAnimationFrame(() => this.focusModalSearchWhenVisible(attempt + 1));
    }
  }

  private closeModal(restoreFocus = true) {
    this.modalOpen = false;
    this.modalLoadingMore = false;
    this.lastFailedAppend = false;
    this.clearModalDebounceTimer();
    this.modalAbort?.abort();
    if (restoreFocus) {
      this.focusInput();
    }
  }

  private async fetchModalRows(opts?: { append?: boolean; resetScroll?: boolean }) {
    const append = Boolean(opts?.append);
    const t = getTranslation(this.currentLang);
    const seq = ++this.modalRequestSeq;
    this.modalAbort?.abort();
    const controller = new AbortController();
    this.modalAbort = controller;

    if (append) {
      this.modalLoadingMore = true;
    } else {
      this.modalLoading = true;
      this.modalLoadingMore = false;
    }
    this.modalError = '';
    this.lastFailedAppend = false;

    try {
      const cleanFilters: Record<string, string> = {};
      for (const [k, v] of Object.entries(this.modalFilterValues)) {
        if (v.trim()) cleanFilters[k] = v.trim();
      }

      const res = await this.executeQuery({
        query: this.modalSearchQuery.trim() || undefined,
        filters: Object.keys(cleanFilters).length > 0 ? cleanFilters : undefined,
        sortField: this.modalSortField || undefined,
        sortDirection: this.modalSortField ? this.modalSortDirection : undefined,
        paginationMode: this.paginationMode,
        page: this.modalPage,
        cursor: this.modalCursor,
        pageSize: this.modalPageSize,
        signal: controller.signal,
      });

      if (seq !== this.modalRequestSeq || controller.signal.aborted) return;

      if (append) {
        const existingIds = new Set(this.modalRows.map((r) => r.id));
        const nextItems = res.items.filter((item) => !existingIds.has(item.id));
        this.modalRows = [...this.modalRows, ...nextItems];
      } else {
        this.modalRows = res.items;
        this.modalActiveRowIndex = this.modalRows.length > 0 ? 0 : -1;
        if (opts?.resetScroll !== false) {
          requestAnimationFrame(() => {
            this.modalDataGridRef.value?.scrollToTop();
          });
        }
      }

      this.modalTotalCount = res.totalCount;
      this.modalNextCursor = res.nextCursor ?? null;
      this.modalHasNext =
        res.hasNext ??
        (this.paginationMode === 'cursor'
          ? Boolean(res.nextCursor)
          : res.totalCount !== undefined
          ? this.modalPage * this.modalPageSize < res.totalCount
          : res.items.length >= this.modalPageSize);
      this.modalLoading = false;
      this.modalLoadingMore = false;
      this.liveAnnouncement = t.entityLookup.a11yLoadedCount(this.modalRows.length);
    } catch (err) {
      if (isAbortError(err) || seq !== this.modalRequestSeq) return;
      this.modalLoading = false;
      this.modalLoadingMore = false;
      this.lastFailedAppend = append;
      if (append) {
        this.modalPage = Math.max(1, this.modalPage - 1);
        if (this.paginationMode === 'cursor' && this.modalCursorHistory.length > 0) {
          const hist = [...this.modalCursorHistory];
          this.modalCursor = hist.pop() ?? null;
          this.modalCursorHistory = hist;
        }
      }
      this.modalError = t.entityLookup.errorGeneric;
    }
  }

  private async loadNextVirtualChunk() {
    if (!this.modalHasNext || this.modalLoading || this.modalLoadingMore) {
      return;
    }
    if (this.paginationMode === 'cursor') {
      if (!this.modalNextCursor) return;
      this.modalCursorHistory = [...this.modalCursorHistory, this.modalCursor];
      this.modalCursor = this.modalNextCursor;
      this.modalPage += 1;
    } else {
      this.modalPage += 1;
    }
    await this.fetchModalRows({ append: true, resetScroll: false });
  }

  private handleGridScroll = (e: CustomEvent<DataGridScrollDetail>) => {
    if (
      e.detail.remainingBottom < 220 &&
      !this.modalLoading &&
      !this.modalLoadingMore &&
      this.modalHasNext &&
      !this.modalError
    ) {
      void this.loadNextVirtualChunk();
    }
  };

  private handleGridSortChange = (e: CustomEvent<DataGridSortChangeDetail>) => {
    const primary = e.detail.sortRules[0];
    this.modalSortField = primary?.field ?? '';
    this.modalSortDirection = primary?.direction ?? 'asc';
    this.modalPage = 1;
    this.modalCursor = null;
    this.modalCursorHistory = [];
    void this.fetchModalRows({ append: false, resetScroll: true });
  };

  private handleGridSelectionChange = (e: CustomEvent<DataGridSelectionChangeDetail>) => {
    if (this.mode !== 'multiple') return;
    const byIdFromPage = new Map<string, EntityLookupItem>();
    for (const row of e.detail.selectedRows) {
      const item = row as unknown as EntityLookupItem;
      if (item.id) byIdFromPage.set(item.id, item);
    }
    const next = new Map<string, EntityLookupItem>();
    for (const id of e.detail.selectedIds) {
      const found =
        byIdFromPage.get(id) ??
        this.modalDraftSelected.get(id) ??
        this.modalRows.find((r) => r.id === id) ??
        this.internalSelected.find((r) => r.id === id);
      if (found) next.set(id, found);
    }
    this.modalDraftSelected = next;
  };

  private handleGridRowClick = (e: CustomEvent<DataGridRowClickDetail>) => {
    const item = e.detail.row as unknown as EntityLookupItem;
    const idx = this.modalRows.findIndex((r) => r.id === item.id);
    if (idx >= 0) this.modalActiveRowIndex = idx;

    if (this.mode === 'single') {
      this.commitSelection([item]);
      this.closeModal(true);
    } else {
      const next = new Map(this.modalDraftSelected);
      if (next.has(item.id)) next.delete(item.id);
      else next.set(item.id, item);
      this.modalDraftSelected = next;
    }
  };

  private handleGridRowActivate = (e: CustomEvent<DataGridRowClickDetail>) => {
    const item = e.detail.row as unknown as EntityLookupItem;
    if (this.mode === 'single') {
      this.commitSelection([item]);
      this.closeModal(true);
    } else {
      if (this.modalDraftSelected.size === 0) {
        const next = new Map(this.modalDraftSelected);
        next.set(item.id, item);
        this.modalDraftSelected = next;
      }
      this.confirmModalSelection();
    }
  };

  private confirmModalSelection() {
    this.commitSelection(Array.from(this.modalDraftSelected.values()));
    this.closeModal(true);
  }

  // =================
  // Modal keyboard navigation (focus trap)
  // =================

  /**
   * Фокус-трап диалога: Tab/Shift+Tab циклится внутри модалки (заголовок → поля
   * фильтра → грид → кнопки футера), focus не уходит на компоненты под модалкой.
   * Слушатель висит на window (bubble): keydown из BODY / элементов за модалкой
   * не проходит через <app-modal>, поэтому трап должен ловить их на уровне окна.
   */
  private handleModalKeyDown = (e: KeyboardEvent) => {
    if (!this.modalOpen || e.key !== 'Tab') return;
    const modalEl = this.modalElementRef.value;
    if (!modalEl) return;
    const focusables = this.collectModalFocusables(modalEl);
    if (focusables.length === 0) return;
    e.preventDefault();
    // document.activeElement ретаргетится до shadow-хоста — спускаемся к реально
    // сфокусированному потомку, иначе indexOf всегда -1 и Tab зацикливается
    let active = document.activeElement as HTMLElement | null;
    while (active && !focusables.includes(active) && active.shadowRoot) {
      active = active.shadowRoot.activeElement as HTMLElement | null;
    }
    const idx = active ? focusables.indexOf(active) : -1;
    const dir = e.shiftKey ? -1 : 1;
    const next =
      idx === -1
        ? dir === 1
          ? focusables[0]
          : focusables[focusables.length - 1]
        : focusables[(idx + dir + focusables.length) % focusables.length];
    next?.focus();
  };

  private isModalFocusable(el: Element): el is HTMLElement {
    if (!(el instanceof HTMLElement)) return false;
    if (el.hasAttribute('disabled') || el.hasAttribute('inert')) return false;
    if (el.hidden) return false;
    const tabIndex = el.getAttribute('tabindex');
    const naturallyFocusable =
      el.tagName === 'INPUT' ||
      el.tagName === 'SELECT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'BUTTON' ||
      el.tagName === 'A';
    if (!naturallyFocusable && tabIndex === null) return false;
    if (tabIndex !== null && Number(tabIndex) < 0) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return true;
  }

  /** Обходит composed-дерево модалки (shadow DOM + слоты) в порядке фокусировки. */
  private collectModalFocusables(modalEl: Element): HTMLElement[] {
    const out: HTMLElement[] = [];
    const walkNode = (node: Node) => {
      if (node instanceof HTMLSlotElement) {
        for (const assigned of node.assignedElements({ flatten: true })) walkComposed(assigned);
      } else if (node instanceof Element) {
        walkComposed(node);
      }
    };
    const walkComposed = (el: Element) => {
      if (this.isModalFocusable(el)) out.push(el);
      const scope: ParentNode = el.shadowRoot ?? el;
      for (const node of Array.from(scope.childNodes)) walkNode(node);
    };
    walkComposed(modalEl);
    return out;
  }

  private scheduleModalDebouncedSearch() {
    this.clearModalDebounceTimer();
    this.modalRequestSeq += 1;
    this.modalAbort?.abort();
    this.modalLoading = false;
    this.modalLoadingMore = false;

    const delay = this.effectiveDebounceMs;
    this.modalDebounceTimer = window.setTimeout(() => {
      this.modalDebounceTimer = null;
      if (!this.modalOpen) return;
      this.modalPage = 1;
      this.modalCursor = null;
      this.modalCursorHistory = [];
      void this.fetchModalRows({ append: false, resetScroll: true });
    }, delay);
  }

  private resetModalFilters() {
    this.clearModalDebounceTimer();
    this.modalSearchQuery = '';
    this.modalFilterValues = {};
    this.modalPage = 1;
    this.modalCursor = null;
    this.modalCursorHistory = [];
    void this.fetchModalRows({ append: false, resetScroll: true });
  }

  // ====================
  // Portal Synchronization
  // ====================

  protected updated() {
    if (this.dropdownOpen && !this.modalOpen && !this.disabled && !this.readonly) {
      const tpl = this.renderDropdownTemplate();
      if (!this.dropdownPortal) {
        this.dropdownPortal = portalManager.mountTemplate({
          kind: 'popup',
          styles: portalStyles,
          template: tpl,
          host: this,
          closeOnBackdrop: true,
          onClose: () => this.closeDropdown(true),
        });
      } else {
        this.dropdownPortal.update(tpl);
      }
    } else {
      this.closeDropdownPortal();
    }
  }

  // =================
  // Render Helpers
  // =================

  private renderHighlighted(text: string, query: string): TemplateResult | string {
    const trimmed = query.trim();
    if (!text || !trimmed) return text;
    const regex = new RegExp(`(${escapeRegExp(trimmed)})`, 'gi');
    const parts = text.split(regex);
    if (parts.length <= 1) return text;
    return html`${parts.map((part, idx) =>
      idx % 2 === 1 ? html`<mark class="match-hl">${part}</mark>` : part
    )}`;
  }

  private renderInspectAction(entity: EntityLookupItem, compact = false) {
    const t = getTranslation(this.currentLang);
    const href = this.resolveDetailHref(entity);
    const label = t.entityLookup.inspectEntity(`${entity.code} ${entity.name}`.trim());

    if (href) {
      return html`
        <a
          class="${compact ? 'chip-inspect-link' : 'icon-action-link inspect-link'}"
          href="${href}"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="${label}"
          title="${label}"
          @click="${(e: Event) => {
            e.stopPropagation();
            this.triggerInspectCallback(entity);
          }}"
        >
          ${iconArrowUpRight(compact ? 12 : 15)}
        </a>
      `;
    }

    if (this.onInspect) {
      return html`
        <button
          type="button"
          class="${compact ? 'chip-inspect-btn' : 'icon-action-btn inspect-btn'}"
          aria-label="${label}"
          title="${label}"
          @pointerdown="${(e: Event) => {
            e.preventDefault();
            this.suppressBlurResolution = true;
          }}"
          @click="${(e: Event) => {
            e.stopPropagation();
            this.triggerInspectCallback(entity);
          }}"
        >
          ${iconArrowUpRight(compact ? 12 : 15)}
        </button>
      `;
    }

    return nothing;
  }

  private readonly inspectCellTemplate: DataGridCellTemplate = (row: Record<string, unknown>) =>
    this.renderRowInspect(row as EntityLookupItem);

  private renderRowInspect(entity: EntityLookupItem) {
    const t = getTranslation(this.currentLang);
    const href = this.resolveDetailHref(entity);
    const label = t.entityLookup.inspectEntity(`${entity.code} ${entity.name}`.trim());

    if (href) {
      return html`
        <a
          class="dg-inspect-link"
          href="${href}"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="${label}"
          title="${label}"
          @click="${(e: Event) => {
            e.stopPropagation();
            this.triggerInspectCallback(entity);
          }}"
        >
          ${iconArrowUpRight(15)}
        </a>
      `;
    }

    return html`
      <button
        type="button"
        class="dg-inspect-btn"
        aria-label="${label}"
        title="${label}"
        @click="${(e: Event) => {
          e.stopPropagation();
          this.triggerInspectCallback(entity);
        }}"
      >
        ${iconArrowUpRight(15)}
      </button>
    `;
  }

  private renderDropdownTemplate(): TemplateResult {
    const t = getTranslation(this.currentLang);
    const panelStyle =
      this.panelBottom !== null
        ? `left: ${this.panelLeft}px; width: ${this.panelWidth}px; bottom: ${this.panelBottom}px; top: auto; max-height: ${this.panelMaxHeight}px;`
        : `left: ${this.panelLeft}px; width: ${this.panelWidth}px; top: ${this.panelTop ?? 0}px; bottom: auto; max-height: ${this.panelMaxHeight}px;`;

    return html`
      <div class="dropdown-panel" style="${panelStyle}">
        ${this.dropdownLoading
          ? html`
              <div class="dropdown-state">
                <span class="spinner-sm" aria-hidden="true"></span>
                <span>${t.entityLookup.loading}</span>
              </div>
            `
          : this.dropdownError
          ? html`
              <div class="dropdown-state is-error" role="alert">
                <span>${iconAlertTriangle(18)}</span>
                <span>${this.dropdownError}</span>
                <button
                  type="button"
                  class="pf-btn"
                  @pointerdown="${(e: Event) => e.preventDefault()}"
                  @click="${() => void this.fetchDropdownResults(this.inputValue.trim())}"
                >
                  ${iconRefreshCw(13)}
                  <span>${t.entityLookup.errorRetry}</span>
                </button>
              </div>
            `
          : this.dropdownItems.length === 0
          ? html`<div class="dropdown-state">${t.entityLookup.noResults}</div>`
          : html`
              <div
                class="dropdown-list themed-scroll"
                id="${this.listboxId}"
                role="listbox"
                aria-label="${t.entityLookup.ariaDropdownLabel}"
                aria-multiselectable="${this.mode === 'multiple' ? 'true' : 'false'}"
                ${ref(this.dropdownListRef)}
              >
                ${this.dropdownItems.map((item, idx) => {
                  const selected = this.isEntitySelected(item.id);
                  const active = idx === this.dropdownActiveIndex;
                  return html`
                    <div
                      id="${this.listboxId}-opt-${idx}"
                      class="dropdown-option ${active ? 'is-active' : ''} ${selected ? 'is-selected' : ''}"
                      role="option"
                      aria-selected="${selected ? 'true' : 'false'}"
                      data-option-index="${idx}"
                      @pointerdown="${(e: Event) => e.preventDefault()}"
                      @mouseenter="${() => {
                        this.dropdownActiveIndex = idx;
                      }}"
                      @click="${() => this.selectEntity(item, { fromDropdown: true })}"
                    >
                      <div class="dropdown-option-main">
                        <div class="dropdown-option-title">
                          ${item.code
                            ? html`<span class="option-code">${this.renderHighlighted(item.code, this.lastDropdownQuery)}</span>`
                            : nothing}
                          <span class="option-name">${this.renderHighlighted(item.name, this.lastDropdownQuery)}</span>
                        </div>
                        ${item.subtitle
                          ? html`<span class="option-subtitle">${item.subtitle}</span>`
                          : nothing}
                      </div>
                      <div class="dropdown-option-right">
                        ${selected ? html`<span class="option-check">${iconCheck(15)}</span>` : nothing}
                      </div>
                    </div>
                  `;
                })}
              </div>
            `}

        <div class="dropdown-footer">
          <span>
            ${this.dropdownItems.length > 0
              ? t.entityLookup.dropdownFooterHint(this.dropdownItems.length, this.dropdownTotalCount)
              : t.entityLookup.searchHint}
          </span>
          <button
            type="button"
            class="dropdown-open-grid-btn"
            @pointerdown="${(e: Event) => e.preventDefault()}"
            @click="${() => this.openModal()}"
          >
            ${iconTable(13)}
            <span>${t.entityLookup.openGridTitle}</span>
          </button>
        </div>
      </div>
    `;
  }

  /**
   * Modal Data Grid dialog. ВАЖНО: рендерится в render() безусловно — при open=true
   * app-modal переносит себя в портал, при open=false возвращает на исходное место.
   * Условное удаление app-modal из шаблона (`modalOpen ? ... : nothing`) сиротит
   * элемент в портале (Lit не может удалить перенесённый узел) и диалог зависает.
   */
  private renderModalTemplate(): TemplateResult {
    const t = getTranslation(this.currentLang);
    const cols = this.getEffectiveColumns();
    const total = this.modalRows.length;
    const showRowInspect = Boolean(this.detailUrlTemplate || this.getDetailHref || this.onInspect);

    return html`
      <app-modal
        .open="${this.modalOpen}"
        size="xl"
        caption="${t.entityLookup.modalTitle}"
        style="--modal-height: min(740px, calc(100vh - 2rem)); --modal-max-height: min(740px, calc(100vh - 2rem));"
        @close="${() => this.closeModal(true)}"
        ${ref(this.modalElementRef)}
      >
        <form
          class="modal-filters"
          @submit="${(e: Event) => {
            e.preventDefault();
            this.clearModalDebounceTimer();
            this.modalPage = 1;
            this.modalCursor = null;
            this.modalCursorHistory = [];
            void this.fetchModalRows({ append: false, resetScroll: true });
          }}"
        >
          <div class="filter-field is-search">
            <label class="filter-field-label" for="${this.inputId}-modal-q">
              ${t.entityLookup.modalSearchLabel}
            </label>
            <input
              id="${this.inputId}-modal-q"
              class="filter-input"
              type="text"
              .value="${this.modalSearchQuery}"
              placeholder="${t.entityLookup.modalSearchPlaceholder}"
              @input="${(e: Event) => {
                this.modalSearchQuery = (e.target as HTMLInputElement).value;
                this.scheduleModalDebouncedSearch();
              }}"
              @keydown="${(e: KeyboardEvent) => {
                if (e.key === 'ArrowDown' && this.modalRows.length > 0) {
                  e.preventDefault();
                  this.modalActiveRowIndex = Math.max(0, this.modalActiveRowIndex);
                  const grid = this.modalDataGridRef.value;
                  grid?.focusGrid();
                  grid?.ensureRowInView(this.modalActiveRowIndex);
                }
              }}"
              ${ref(this.modalSearchInputRef)}
            />
          </div>

          ${this.filters.map((f) => html`
            <div class="filter-field">
              <label class="filter-field-label" for="${this.inputId}-flt-${f.key}">
                ${f.label}
              </label>
              ${f.type === 'select'
                ? html`
                    <select
                      id="${this.inputId}-flt-${f.key}"
                      class="filter-select"
                      .value="${this.modalFilterValues[f.key] ?? ''}"
                      @change="${(e: Event) => {
                        this.clearModalDebounceTimer();
                        this.modalFilterValues = {
                          ...this.modalFilterValues,
                          [f.key]: (e.target as HTMLSelectElement).value,
                        };
                        this.modalPage = 1;
                        this.modalCursor = null;
                        this.modalCursorHistory = [];
                        void this.fetchModalRows({ append: false, resetScroll: true });
                      }}"
                    >
                      <option value="">—</option>
                      ${(f.options ?? []).map(
                        (opt) => html`<option value="${opt.value}">${opt.label}</option>`
                      )}
                    </select>
                  `
                : html`
                    <input
                      id="${this.inputId}-flt-${f.key}"
                      class="filter-input"
                      type="text"
                      .value="${this.modalFilterValues[f.key] ?? ''}"
                      placeholder="${f.placeholder ?? ''}"
                      @input="${(e: Event) => {
                        this.modalFilterValues = {
                          ...this.modalFilterValues,
                          [f.key]: (e.target as HTMLInputElement).value,
                        };
                        this.scheduleModalDebouncedSearch();
                      }}"
                    />
                  `}
            </div>
          `)}

          <div class="filter-actions">
            <button type="submit" class="pf-btn is-primary">
              ${iconFilter(14)}
              <span>${t.entityLookup.applyFilters}</span>
            </button>
            <button
              type="button"
              class="pf-btn is-ghost"
              @click="${() => this.resetModalFilters()}"
            >
              ${t.entityLookup.resetFilters}
            </button>
          </div>
        </form>

        ${this.modalError
          ? html`
              <div class="modal-banner" role="alert">
                <span class="modal-banner-msg">
                  ${iconAlertTriangle(16)}
                  <span>${this.modalError}</span>
                </span>
                <button
                  type="button"
                  class="pf-btn"
                  @click="${() =>
                    this.lastFailedAppend
                      ? void this.loadNextVirtualChunk()
                      : void this.fetchModalRows({ append: false, resetScroll: true })}"
                >
                  ${iconRefreshCw(13)}
                  <span>${t.entityLookup.errorRetry}</span>
                </button>
              </div>
            `
          : nothing}

        <div
          class="modal-grid-host"
          role="region"
          aria-label="${t.entityLookup.ariaGridLabel}"
        >
          <app-data-grid
            class="modal-data-grid"
            row-key="id"
            .rows="${this.modalRows}"
            .selectable="${this.mode === 'multiple'}"
            .selectedKeys="${this.mode === 'multiple' ? Array.from(this.modalDraftSelected.keys()) : []}"
            .virtual="${true}"
            .externalSort="${true}"
            .hideToolbar="${true}"
            .hideFooter="${true}"
            .hideDensitySwitch="${true}"
            .keyboardNavigation="${true}"
            .activeRowIndex="${this.modalActiveRowIndex}"
            .emptyText="${t.entityLookup.noResults}"
            @grid-scroll="${this.handleGridScroll}"
            @sort-change="${this.handleGridSortChange}"
            @selection-change="${this.handleGridSelectionChange}"
            @row-click="${this.handleGridRowClick}"
            @row-activate="${this.handleGridRowActivate}"
            @active-row-change="${(e: CustomEvent<DataGridActiveRowChangeDetail>) => {
              this.modalActiveRowIndex = e.detail.index;
              if (
                e.detail.index >= this.modalRows.length - 5 &&
                this.modalHasNext &&
                !this.modalLoading &&
                !this.modalLoadingMore &&
                !this.modalError
              ) {
                void this.loadNextVirtualChunk();
              }
            }}"
            ${ref(this.modalDataGridRef)}
          >
            ${cols.map(
              (col) => html`
                <app-data-grid-column
                  field="${col.field}"
                  caption="${col.caption}"
                  .width="${col.width ?? (col.field === 'code' ? 150 : 220)}"
                  .minWidth="${col.minWidth ?? 80}"
                  .sortable="${Boolean(col.sortable)}"
                  .groupable="${false}"
                  align="${col.align ?? 'left'}"
                  cell-type="${col.cellType ?? (col.field === 'code' ? 'key' : 'text')}"
                  .template="${col.template}"
                ></app-data-grid-column>
              `
            )}
            ${showRowInspect
              ? html`
                  <app-data-grid-column
                    field="_actions"
                    caption="${t.entityLookup.colActions}"
                    .width="${84}"
                    .minWidth="${72}"
                    align="center"
                    .sortable="${false}"
                    .groupable="${false}"
                    .resizable="${false}"
                    .reorderable="${false}"
                    .hideable="${false}"
                    .exportable="${false}"
                    .template="${this.inspectCellTemplate}"
                  ></app-data-grid-column>
                `
              : nothing}
          </app-data-grid>

          ${this.modalLoading || this.modalLoadingMore
            ? html`
                <div class="grid-loading-overlay" aria-live="polite">
                  <span class="spinner-sm" aria-hidden="true"></span>
                  <span>${t.entityLookup.loading}</span>
                </div>
              `
            : nothing}
        </div>

        <div slot="footer" class="lookup-modal-footer">
          <span class="footer-meta">
            ${t.entityLookup.loadedOfTotal(total, this.modalTotalCount)}
          </span>
          <div class="footer-actions">
            <app-button
              size="sm"
              variant="secondary"
              @click="${() => this.closeModal(true)}"
            >
              ${t.entityLookup.cancelSelection}
            </app-button>
            ${this.mode === 'multiple'
              ? html`
                  <app-button
                    size="sm"
                    variant="primary"
                    @click="${() => this.confirmModalSelection()}"
                  >
                    ${this.modalDraftSelected.size > 0
                      ? t.entityLookup.confirmSelectionCount(this.modalDraftSelected.size)
                      : t.entityLookup.confirmSelection}
                  </app-button>
                `
              : nothing}
          </div>
        </div>
      </app-modal>
    `;
  }

  render() {
    const t = getTranslation(this.currentLang);
    const singleSelected = this.mode === 'single' ? this.internalSelected[0] ?? null : null;
    const effectivePlaceholder = this.placeholder || t.entityLookup.placeholder;
    const activeDescendant =
      this.dropdownOpen && this.dropdownActiveIndex >= 0
        ? `${this.listboxId}-opt-${this.dropdownActiveIndex}`
        : '';

    const showSingleClear =
      this.mode === 'single' &&
      this.clearable &&
      !this.disabled &&
      !this.readonly &&
      (Boolean(singleSelected) || this.inputValue.length > 0);

    const feedbackText = this.error || this.inlineStatusMessage || this.hint;
    const feedbackClass = this.error
      ? 'error-text'
      : this.inlineStatusMessage
      ? this.inlineStatusKind === 'error'
        ? 'error-text'
        : 'warning-text'
      : 'helper-text';

    return html`
      <div class="sr-only" aria-live="polite" aria-atomic="true">
        ${this.liveAnnouncement}
      </div>

      <div class="declarative-slot">
        <slot @slotchange="${this.handleSlotChange}"></slot>
      </div>

      <div class="lookup-group">
        ${this.label
          ? html`
              <label id="${this.labelId}" class="lookup-label" for="${this.inputId}">
                <span>${this.label}</span>
                ${this.required ? html`<span class="required-star" aria-hidden="true">*</span>` : nothing}
              </label>
            `
          : nothing}

        <div class="lookup-shell">
          <div
            class="lookup-control size-${this.size} ${this.inputFocused ? 'is-focused' : ''} ${this.dropdownOpen ? 'is-open' : ''} ${this.error ? 'has-error' : ''} ${this.disabled ? 'is-disabled' : ''}"
            ${ref(this.controlRef)}
          >
            <span class="search-prefix-icon" aria-hidden="true">${iconSearch(15)}</span>

            ${this.mode === 'single' && singleSelected && !this.inputTextDirty && singleSelected.code
              ? html`<span class="selected-code-badge">${singleSelected.code}</span>`
              : nothing}

            <input
              id="${this.inputId}"
              class="lookup-input"
              type="text"
              role="combobox"
              autocomplete="off"
              spellcheck="false"
              .value="${this.inputValue}"
              placeholder="${effectivePlaceholder}"
              ?disabled="${this.disabled}"
              ?readonly="${this.readonly}"
              ?required="${this.required && this.internalSelected.length === 0}"
              aria-autocomplete="list"
              aria-haspopup="listbox"
              aria-expanded="${this.dropdownOpen ? 'true' : 'false'}"
              aria-controls="${this.listboxId}"
              aria-activedescendant="${activeDescendant}"
              aria-labelledby="${this.label ? this.labelId : ''}"
              aria-label="${this.label ? '' : effectivePlaceholder}"
              aria-describedby="${feedbackText ? this.feedbackId : ''}"
              aria-invalid="${this.error ? 'true' : 'false'}"
              @focus="${this.handleInputFocus}"
              @blur="${this.handleInputBlur}"
              @input="${this.handleInputChange}"
              @keydown="${this.handleInputKeyDown}"
              ${ref(this.inputRef)}
            />

            ${this.isResolvingCode
              ? html`<span class="resolving-spinner" aria-hidden="true"></span>`
              : nothing}

            <div class="control-actions">
              ${showSingleClear
                ? html`
                    <button
                      type="button"
                      class="icon-action-btn clear-btn"
                      aria-label="${t.entityLookup.clearSelection}"
                      title="${t.entityLookup.clearSelection}"
                      @pointerdown="${(e: Event) => {
                        e.preventDefault();
                        this.suppressBlurResolution = true;
                      }}"
                      @click="${() => this.clearAllSelections()}"
                    >
                      ${iconX(14)}
                    </button>
                  `
                : nothing}

              ${this.mode === 'single' && singleSelected && this.canInspectEntity(singleSelected)
                ? this.renderInspectAction(singleSelected, false)
                : nothing}

              <button
                type="button"
                class="icon-action-btn browse-btn"
                ?disabled="${this.disabled || this.readonly}"
                aria-label="${t.entityLookup.openGridTitle}"
                title="${t.entityLookup.openGridTitle}"
                @pointerdown="${(e: Event) => {
                  e.preventDefault();
                  this.suppressBlurResolution = true;
                }}"
                @click="${() => this.openModal()}"
              >
                ${iconTable(15)}
              </button>
            </div>
          </div>

          ${this.mode === 'multiple' && this.internalSelected.length > 0
            ? html`
                <div class="chips-bar themed-scroll" role="list" aria-label="${t.entityLookup.selectedCount(this.internalSelected.length)}">
                  ${this.internalSelected.map(
                    (item) => html`
                      <span class="entity-chip" role="listitem">
                        ${item.code ? html`<span class="chip-code">${item.code}</span>` : nothing}
                        <span class="chip-name">${item.name}</span>
                        ${this.canInspectEntity(item) ? this.renderInspectAction(item, true) : nothing}
                        ${!this.disabled && !this.readonly
                          ? html`
                              <button
                                type="button"
                                class="chip-remove-btn"
                                aria-label="${t.entityLookup.removeItem(item.name)}"
                                title="${t.entityLookup.removeItem(item.name)}"
                                @click="${() => this.removeSelectedChip(item)}"
                              >
                                ${iconX(12)}
                              </button>
                            `
                          : nothing}
                      </span>
                    `
                  )}

                  ${!this.disabled && !this.readonly
                    ? html`
                        <button
                          type="button"
                          class="clear-all-btn"
                          @click="${() => this.clearAllSelections()}"
                        >
                          ${t.entityLookup.clearAll}
                        </button>
                      `
                    : nothing}
                </div>
              `
            : nothing}
        </div>

        ${feedbackText
          ? html`
              <span
                id="${this.feedbackId}"
                class="feedback-text ${feedbackClass}"
                role="${this.error ? 'alert' : 'status'}"
              >
                ${feedbackText}
              </span>
            `
          : nothing}
      </div>

      ${this.renderModalTemplate()}
    `;
  }
}

export { AppEntityLookup as EntityLookup };
