import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROW_HEIGHT_COMPACT,
  DEFAULT_ROW_HEIGHT_COMFORTABLE,
  ExportColumnDef,
  buildGridExportContent,
  computeColumnTotal,
  formatColumnTotalValue,
  isActionsColumn,
  normalizeExportFilename,
  resolveFieldPath,
  resolveRowHeightPx,
  selectExportColumns,
  serializeExportCell,
  toNumericValue,
} from './data-grid-utils';

function mkCol(overrides: Partial<ExportColumnDef> = {}): ExportColumnDef {
  return { field: 'name', caption: 'Name', exportable: true, ...overrides };
}

describe('resolveFieldPath', () => {
  it('reads direct and nested fields', () => {
    const row = { name: 'A', company: { name: 'Acme' } };
    expect(resolveFieldPath(row, 'name')).toBe('A');
    expect(resolveFieldPath(row, 'company.name')).toBe('Acme');
  });

  it('returns undefined for missing, empty fields and broken paths', () => {
    expect(resolveFieldPath({ name: 'A' }, 'missing')).toBeUndefined();
    expect(resolveFieldPath({ name: 'A' }, '')).toBeUndefined();
    expect(resolveFieldPath({ name: 'A' }, 'company.name')).toBeUndefined();
    expect(resolveFieldPath({ company: 'str' }, 'company.name')).toBeUndefined();
  });
});

describe('isActionsColumn / resolveRowHeightPx', () => {
  it('detects actions columns', () => {
    expect(isActionsColumn({ field: '_actions' })).toBe(true);
    expect(isActionsColumn({ field: 'actions' })).toBe(true);
    expect(isActionsColumn({ field: 'x', cellType: 'actions' })).toBe(true);
    expect(isActionsColumn({ field: 'name' })).toBe(false);
  });

  it('uses a valid positive rowHeight prop, otherwise density defaults', () => {
    expect(resolveRowHeightPx(50, false)).toBe(50);
    expect(resolveRowHeightPx(50, true)).toBe(50);
    expect(resolveRowHeightPx(0, false)).toBe(DEFAULT_ROW_HEIGHT_COMFORTABLE);
    expect(resolveRowHeightPx(-5, true)).toBe(DEFAULT_ROW_HEIGHT_COMPACT);
    expect(resolveRowHeightPx(undefined, false)).toBe(DEFAULT_ROW_HEIGHT_COMFORTABLE);
    expect(resolveRowHeightPx(undefined, true)).toBe(DEFAULT_ROW_HEIGHT_COMPACT);
  });
});

describe('toNumericValue', () => {
  it('parses numbers and ru-style decimal strings', () => {
    expect(toNumericValue(42)).toBe(42);
    expect(toNumericValue('42')).toBe(42);
    expect(toNumericValue('1 234,56')).toBe(1234.56);
    expect(toNumericValue('-3.5')).toBe(-3.5);
  });

  it('returns null for junk', () => {
    expect(toNumericValue('')).toBeNull();
    expect(toNumericValue('abc')).toBeNull();
    expect(toNumericValue(null)).toBeNull();
    expect(toNumericValue(undefined)).toBeNull();
    expect(toNumericValue(Infinity)).toBeNull();
    expect(toNumericValue(NaN)).toBeNull();
  });
});

describe('computeColumnTotal', () => {
  const rows = [
    { qty: '3', price: '10' },
    { qty: '', price: '20,5' },
    { qty: null, price: 'abc' },
  ];

  it('count skips empty and null values', () => {
    expect(computeColumnTotal(rows, 'qty', 'count')).toBe(1);
    // 'abc' is a non-empty value and counts too
    expect(computeColumnTotal(rows, 'price', 'count')).toBe(3);
  });

  it('sum / avg / min / max over numeric values only', () => {
    const nums = [{ a: 1 }, { a: 2 }, { a: '3,5' }, { a: 'x' }];
    expect(computeColumnTotal(nums, 'a', 'sum')).toBeCloseTo(6.5);
    expect(computeColumnTotal(nums, 'a', 'avg')).toBeCloseTo(6.5 / 3);
    expect(computeColumnTotal(nums, 'a', 'min')).toBe(1);
    expect(computeColumnTotal(nums, 'a', 'max')).toBe(3.5);
  });

  it('returns null when there are no numeric values', () => {
    expect(computeColumnTotal([{ a: 'x' }], 'a', 'sum')).toBeNull();
  });

  it('supports a custom resolver', () => {
    const nested = [{ c: { v: 5 } }];
    expect(computeColumnTotal(nested, 'c.v', 'sum', resolveFieldPath)).toBe(5);
  });
});

describe('formatColumnTotalValue', () => {
  it('renders an em dash for null', () => {
    expect(formatColumnTotalValue(null, 'sum')).toBe('—');
  });

  it('prefers a custom totalFormatter', () => {
    expect(formatColumnTotalValue(12, 'sum', 'ru', (v) => `${v} rub`)).toBe('12 rub');
  });

  it('formats count without fraction digits', () => {
    expect(formatColumnTotalValue(42, 'count')).toBe('42');
  });

  it('formats integers and decimals with at most 2 fraction digits', () => {
    expect(formatColumnTotalValue(7, 'sum')).toBe('7');
    // non-integer values always get 2 fraction digits
    expect(formatColumnTotalValue(2.5, 'sum', 'en')).toBe('2.50');
  });
});

describe('selectExportColumns', () => {
  const cols = [
    mkCol({ field: 'name' }),
    mkCol({ field: 'secret', exportable: false }),
    mkCol({ field: '_actions' }),
    mkCol({ field: 'hiddenCol' }),
  ];

  it('drops non-exportable and actions columns', () => {
    const res = selectExportColumns(cols, new Set(['hiddenCol']), 'all');
    expect(res.map((c) => c.field)).toEqual(['name', 'hiddenCol']);
  });

  it('additionally drops hidden columns in visible scope', () => {
    const res = selectExportColumns(cols, new Set(['hiddenCol']), 'visible');
    expect(res.map((c) => c.field)).toEqual(['name']);
  });
});

describe('serializeExportCell', () => {
  it('handles null, arrays, objects and scalars', () => {
    expect(serializeExportCell(null)).toBe('');
    expect(serializeExportCell(undefined)).toBe('');
    expect(serializeExportCell(['a', null, 2])).toBe('a; ; 2');
    expect(serializeExportCell({ x: 1 })).toBe('{"x":1}');
    expect(serializeExportCell('text')).toBe('text');
  });
});

describe('buildGridExportContent', () => {
  const rows = [
    { name: 'A;B', note: 'say "hi"' },
    { name: 'C', note: null },
  ];
  const cols = [mkCol({ field: 'name', caption: 'Name' }), mkCol({ field: 'note', caption: 'Note' })];

  it('csv: BOM, semicolon separator, quoted escaped cells', () => {
    const res = buildGridExportContent({ format: 'csv', rows, columns: cols });
    expect(res.mimeType).toBe('text/csv;charset=utf-8;');
    expect(res.extension).toBe('csv');
    expect(res.content.startsWith('\uFEFF')).toBe(true);
    expect(res.content).toContain('"Name";"Note"');
    expect(res.content).toContain('"A;B";"say ""hi"""');
    expect(res.content.split('\n')).toHaveLength(3);
  });

  it('json: null for missing values, pretty printed', () => {
    const res = buildGridExportContent({ format: 'json', rows, columns: cols });
    expect(res.mimeType).toBe('application/json;charset=utf-8;');
    const parsed = JSON.parse(res.content);
    expect(parsed).toEqual([
      { name: 'A;B', note: 'say "hi"' },
      { name: 'C', note: null },
    ]);
  });

  it('xls: html table with escaped captions and BOM', () => {
    const res = buildGridExportContent({ format: 'xls', rows, columns: cols });
    expect(res.mimeType).toBe('application/vnd.ms-excel;charset=utf-8;');
    expect(res.content.startsWith('\uFEFF<html')).toBe(true);
    expect(res.content).toContain('<th>Name</th>');
    expect(res.content).toContain('<td>A;B</td>');
  });
});

describe('normalizeExportFilename', () => {
  it('falls back to grid_export and appends date + format', () => {
    expect(normalizeExportFilename(undefined, 'csv', '2026-12-14')).toBe('grid_export_2026-12-14.csv');
  });

  it('strips an existing known extension', () => {
    expect(normalizeExportFilename('report.xlsx', 'json', '2026-12-14')).toBe('report_2026-12-14.json');
    expect(normalizeExportFilename('  my grid.csv ', 'csv', '2026-12-14')).toBe('my grid_2026-12-14.csv');
  });

  it('keeps unknown suffixes as part of the name', () => {
    expect(normalizeExportFilename('data.txt', 'csv', '2026-12-14')).toBe('data.txt_2026-12-14.csv');
  });
});
