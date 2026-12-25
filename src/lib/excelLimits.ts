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
