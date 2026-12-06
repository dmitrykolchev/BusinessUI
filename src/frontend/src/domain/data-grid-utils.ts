import type { DataGridTotalFunction } from '../components/common/app-data-grid-column/app-data-grid-column';

export type GridExportFormat = 'csv' | 'xls' | 'json';
export type GridExportColumnsScope = 'visible' | 'all';

export const DEFAULT_ROW_HEIGHT_COMFORTABLE = 42;
export const DEFAULT_ROW_HEIGHT_COMPACT = 30;

export interface ExportColumnDef {
  field: string;
  caption: string;
  exportable: boolean;
  hidden?: boolean;
}

export interface TotalColumnDef {
  field: string;
  caption: string;
  showTotals: boolean;
  totalFunction?: DataGridTotalFunction;
  totalFormatter?: (value: number, fn: DataGridTotalFunction) => string;
}

export function resolveFieldPath(row: Record<string, unknown>, field: string): unknown {
  if (!field) return undefined;
  if (field in row) return row[field];
  if (!field.includes('.')) return undefined;
  return field.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, row);
}

export function isActionsColumn(col: { field: string; cellType?: string }): boolean {
  return col.cellType === 'actions' || col.field === '_actions' || col.field === 'actions';
}

export function resolveRowHeightPx(
  rowHeightProp: number | undefined,
  isCompactMode: boolean
): number {
  if (typeof rowHeightProp === 'number' && Number.isFinite(rowHeightProp) && rowHeightProp > 0) {
    return Math.round(rowHeightProp);
  }
  return isCompactMode ? DEFAULT_ROW_HEIGHT_COMPACT : DEFAULT_ROW_HEIGHT_COMFORTABLE;
}

export function toNumericValue(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim().replace(/\s+/g, '').replace(',', '.');
    if (!trimmed) return null;
    if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function computeColumnTotal(
  rows: Record<string, unknown>[],
  field: string,
  fn: DataGridTotalFunction,
  resolver: (row: Record<string, unknown>, f: string) => unknown = resolveFieldPath
): number | null {
  if (fn === 'count') {
    let cnt = 0;
    for (const row of rows) {
      const val = resolver(row, field);
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        cnt += 1;
      }
    }
    return cnt;
  }

  const nums: number[] = [];
  for (const row of rows) {
    const n = toNumericValue(resolver(row, field));
    if (n !== null) nums.push(n);
  }
  if (nums.length === 0) return null;

  switch (fn) {
    case 'sum':
      return nums.reduce((acc, v) => acc + v, 0);
    case 'avg':
      return nums.reduce((acc, v) => acc + v, 0) / nums.length;
    case 'min':
      return Math.min(...nums);
    case 'max':
      return Math.max(...nums);
  }
}

export function formatColumnTotalValue(
  value: number | null,
  fn: DataGridTotalFunction,
  lang: 'ru' | 'en' = 'ru',
  totalFormatter?: (value: number, fn: DataGridTotalFunction) => string
): string {
  if (value === null) return '—';
  if (totalFormatter) return totalFormatter(value, fn);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  if (fn === 'count') {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
  }
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function selectExportColumns<T extends ExportColumnDef>(
  orderedColumns: T[],
  hiddenFields: Set<string>,
  scope: GridExportColumnsScope
): T[] {
  return orderedColumns.filter((col) => {
    if (!col.exportable || isActionsColumn(col as { field: string; cellType?: string })) {
      return false;
    }
    if (scope === 'visible' && hiddenFields.has(col.field)) {
      return false;
    }
    return true;
  });
}

function escapeCsvCell(raw: string): string {
  return `"${raw.replace(/"/g, '""')}"`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function serializeExportCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (Array.isArray(val)) return val.map((v) => String(v ?? '')).join('; ');
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export function buildGridExportContent(params: {
  format: GridExportFormat;
  rows: Record<string, unknown>[];
  columns: ExportColumnDef[];
  resolver?: (row: Record<string, unknown>, field: string) => unknown;
}): { content: string; mimeType: string; extension: GridExportFormat } {
  const { format, rows, columns } = params;
  const resolver = params.resolver ?? resolveFieldPath;

  if (format === 'json') {
    const payload = rows.map((row) => {
      const obj: Record<string, unknown> = {};
      for (const col of columns) {
        obj[col.field] = resolver(row, col.field) ?? null;
      }
      return obj;
    });
    return {
      content: JSON.stringify(payload, null, 2),
      mimeType: 'application/json;charset=utf-8;',
      extension: 'json',
    };
  }

  if (format === 'xls') {
    const headerCells = columns.map((c) => `<th>${escapeHtml(c.caption)}</th>`).join('');
    const bodyRows = rows
      .map((row) => {
        const tds = columns
          .map((c) => `<td>${escapeHtml(serializeExportCell(resolver(row, c.field)))}</td>`)
          .join('');
        return `<tr>${tds}</tr>`;
      })
      .join('');
    const html = `\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8" /></head><body><table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></body></html>`;
    return {
      content: html,
      mimeType: 'application/vnd.ms-excel;charset=utf-8;',
      extension: 'xls',
    };
  }

  const headers = columns.map((c) => escapeCsvCell(c.caption));
  const lines = rows.map((row) =>
    columns
      .map((c) => escapeCsvCell(serializeExportCell(resolver(row, c.field))))
      .join(';')
  );
  return {
    content: `\uFEFF${[headers.join(';'), ...lines].join('\n')}`,
    mimeType: 'text/csv;charset=utf-8;',
    extension: 'csv',
  };
}

export function normalizeExportFilename(
  rawName: string | undefined,
  format: GridExportFormat,
  dateStr: string = new Date().toISOString().slice(0, 10)
): string {
  const cleaned = (rawName || 'grid_export')
    .trim()
    .replace(/\.(csv|xls|xlsx|json)$/i, '') || 'grid_export';
  return `${cleaned}_${dateStr}.${format}`;
}
