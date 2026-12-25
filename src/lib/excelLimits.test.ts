import { describe, expect, it } from 'vitest';
import { assertSheetBounds, validateUpload, MAX_UPLOAD_BYTES, MAX_UPLOAD_ROWS, MAX_UPLOAD_COLUMNS } from './excelLimits';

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
