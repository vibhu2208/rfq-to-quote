/** Headers aligned with `parseQuoteSpreadsheet` in `quote-csv.ts`. */
export const QUOTE_CSV_SAMPLE_COLUMNS = [
  "item",
  "description",
  "qty",
  "unit",
  "rate",
  "gst",
] as const;

export function quoteCsvColumnSpecLines(): string[] {
  return [
    "Required: item (or product name) and rate (or unit price).",
    "Optional: description, qty, unit, gst (%).",
    `Sample headers: ${QUOTE_CSV_SAMPLE_COLUMNS.join(", ")}.`,
  ];
}

const SAMPLE_ROWS: Array<Record<(typeof QUOTE_CSV_SAMPLE_COLUMNS)[number], string>> = [
  {
    item: "Business laptop",
    description: "14-inch, 16GB RAM",
    qty: "10",
    unit: "nos",
    rate: "45000",
    gst: "18",
  },
  {
    item: "Wireless mouse",
    description: "",
    qty: "10",
    unit: "pcs",
    rate: "650",
    gst: "18",
  },
];

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildQuoteSampleCsvContent(): string {
  const header = QUOTE_CSV_SAMPLE_COLUMNS.join(",");
  const lines = SAMPLE_ROWS.map((row) =>
    QUOTE_CSV_SAMPLE_COLUMNS.map((col) => escapeCsvCell(row[col])).join(",")
  );
  return [header, ...lines].join("\n") + "\n";
}

export const QUOTE_SAMPLE_CSV_FILENAME = "quote-import-sample.csv";

export function downloadQuoteSampleCsv(
  filename: string = QUOTE_SAMPLE_CSV_FILENAME
): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([buildQuoteSampleCsvContent()], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}