/** Headers the import UI auto-maps (name, company, role, phone, email). */
export const TELEMARKETING_CSV_SAMPLE_COLUMNS = [
  "name",
  "company",
  "role",
  "phone",
  "email",
] as const;

export const TELEMARKETING_CSV_OPTIONAL_COLUMNS = ["name", "company", "role"] as const;

export function telemarketingCsvColumnSpecLines(): string[] {
  return [
    "Required per row: phone and/or email (map at least one of those columns in step 2).",
    `Optional columns: ${TELEMARKETING_CSV_OPTIONAL_COLUMNS.join(", ")}`,
    "Supported headers in the sample: name, company, role, phone, email.",
  ];
}

const SAMPLE_ROWS: Array<Record<(typeof TELEMARKETING_CSV_SAMPLE_COLUMNS)[number], string>> = [
  {
    name: "Rahul Sharma",
    company: "Acme Corp",
    role: "Purchase",
    phone: "9876543210",
    email: "rahul@acme.example",
  },
  {
    name: "Priya Patel",
    company: "Globex Industries",
    role: "Director",
    phone: "9123456789",
    email: "",
  },
];

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildTelemarketingSampleCsvContent(): string {
  const header = TELEMARKETING_CSV_SAMPLE_COLUMNS.join(",");
  const lines = SAMPLE_ROWS.map((row) =>
    TELEMARKETING_CSV_SAMPLE_COLUMNS.map((col) => escapeCsvCell(row[col])).join(",")
  );
  return [header, ...lines].join("\n") + "\n";
}

export const TELEMARKETING_SAMPLE_CSV_FILENAME = "telemarketing-contacts-sample.csv";

export function downloadTelemarketingSampleCsv(
  filename: string = TELEMARKETING_SAMPLE_CSV_FILENAME
): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([buildTelemarketingSampleCsvContent()], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}