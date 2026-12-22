export type ImportField = "name" | "company" | "role" | "phone" | "email";
export type ImportMapping = Record<ImportField, string>;
export type MappedImportRow = Record<ImportField, string>;

const FIELDS: ImportField[] = ["name", "company", "role", "phone", "email"];

export function mapImportRow(row: Record<string, string>, mapping: ImportMapping): MappedImportRow {
  const out = {} as MappedImportRow;
  for (const field of FIELDS) {
    const column = mapping[field];
    out[field] = column ? String(row[column] ?? "").trim() : "";
  }
  return out;
}

export function summarizeImportRows(rows: Record<string, string>[], mapping: ImportMapping) {
  let importable = 0;
  for (const row of rows) {
    const mapped = mapImportRow(row, mapping);
    if (mapped.phone || mapped.email) importable += 1;
  }
  return { total: rows.length, importable, skipped: rows.length - importable };
}
