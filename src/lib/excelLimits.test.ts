import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { assertSheetBounds, readBoundedWorkbook, validateUpload, MAX_UPLOAD_BYTES, MAX_UPLOAD_ROWS, MAX_UPLOAD_COLUMNS } from './excelLimits';

describe('spreadsheet import limits', () => {
  it('accepts supported extensions and exact size boundary', () => {
    expect(validateUpload({ name: 'catalog.XLSX', size: MAX_UPLOAD_BYTES })).toBeNull();
    expect(validateUpload({ name: 'catalog.csv', size: 10 })).toBeNull();
  });
  it('rejects unsupported and oversized files before reading', () => {
    expect(validateUpload({ name: 'catalog.exe', size: 10 })).toMatch(/valid Excel/);
    expect(validateUpload({ name: 'catalog.xls', size: MAX_UPLOAD_BYTES + 1 })).toMatch(/too large/);
  });
  it('rejects oversized or malformed worksheet dimensions', () => {
    expect(() => assertSheetBounds(MAX_UPLOAD_ROWS, MAX_UPLOAD_COLUMNS)).not.toThrow();
    expect(() => assertSheetBounds(MAX_UPLOAD_ROWS + 1)).toThrow(/row limit/);
    expect(() => assertSheetBounds(1, MAX_UPLOAD_COLUMNS + 1)).toThrow(/column limit/);
    expect(() => assertSheetBounds(Infinity)).toThrow();
  });
});


describe('actual XLSX worksheets', () => {
  function workbook(rows: unknown[][]) {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Products');
    return XLSX.write(book, { bookType: 'xlsx', type: 'binary' }) as string;
  }
  it('rejects a truncated reader result rather than silently importing the first 10,000 rows', () => {
    const input = workbook(Array.from({ length: MAX_UPLOAD_ROWS + 5 }, (_, i) => [i]));
    expect(() => readBoundedWorkbook(input)).toThrow(/row limit/);
  });
  it('rejects a worksheet whose data exceeds the column cap', () => {
    expect(() => readBoundedWorkbook(workbook([Array.from({ length: MAX_UPLOAD_COLUMNS + 1 }, (_, i) => i)]))).toThrow(/column limit/);
  });
  it('preserves data on the exact row boundary', () => {
    const rows = Array.from({ length: MAX_UPLOAD_ROWS }, (_, i) => [i]);
    expect(readBoundedWorkbook(workbook(rows))).toEqual(rows);
  });
});

describe('spreadsheet library', () => {
  it('is not older than the fixed release', () => {
    expect(XLSX.version.localeCompare('0.20.3', undefined, { numeric: true })).toBeGreaterThanOrEqual(0);
  });
  it('reads a sheet named __proto__ without changing Object.prototype', () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['__proto__'], ['value']]), '__proto__');
    const before = Object.getOwnPropertyNames(Object.prototype);
    expect(readBoundedWorkbook(XLSX.write(book, { bookType: 'xlsx', type: 'binary' }))).toEqual([['__proto__'], ['value']]);
    expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(before);
  });
});
