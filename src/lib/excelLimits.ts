import * as XLSX from 'xlsx';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_UPLOAD_ROWS = 10_000;
export const MAX_UPLOAD_COLUMNS = 256;

export function validateUpload(file: Pick<File, 'name' | 'size'>): string | null {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return 'Please upload a valid Excel or CSV file (.xlsx, .xls, .csv)';
  if (file.size > MAX_UPLOAD_BYTES) return 'File is too large (maximum 5 MB)';
  return null;
}

export function assertSheetBounds(rows: number, columns = 0) {
  if (!Number.isSafeInteger(rows) || rows > MAX_UPLOAD_ROWS) throw new Error('File exceeds the 10,000 row limit');
  if (!Number.isSafeInteger(columns) || columns > MAX_UPLOAD_COLUMNS) throw new Error('File exceeds the 256 column limit');
}


export function readBoundedWorkbook(data: string | ArrayBuffer): unknown[][] {
  const workbook = XLSX.read(data, {
    type: typeof data === 'string' ? 'binary' : 'array',
    sheetRows: MAX_UPLOAD_ROWS + 1,
    sheets: 0,
  });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!worksheet) throw new Error('File has no worksheets');
  const range = worksheet['!fullref'] ?? worksheet['!ref'];
  if (range) {
    const decoded = XLSX.utils.decode_range(range);
    assertSheetBounds(decoded.e.r - decoded.s.r + 1, decoded.e.c - decoded.s.c + 1);
  }
  const rows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: '' });
  assertSheetBounds(rows.length);
  return rows;
}
