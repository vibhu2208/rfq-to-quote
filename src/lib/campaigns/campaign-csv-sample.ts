export const CAMPAIGN_CSV_REQUIRED_COLUMN = "phone" as const;

export const CAMPAIGN_CSV_OPTIONAL_COLUMNS = [
  "name",
  "company",
  "email",
] as const;

/** Exact header row the sample CSV uses; maps via phone|mobile, name, company, email matchers in the UI. */
export const CAMPAIGN_CSV_ALL_COLUMNS = [
  CAMPAIGN_CSV_REQUIRED_COLUMN,
  ...CAMPAIGN_CSV_OPTIONAL_COLUMNS,
] as const;

export function campaignCsvColumnSpecLines(): string[] {
  return [
    `Required column: ${CAMPAIGN_CSV_REQUIRED_COLUMN}`,
    `Optional columns: ${CAMPAIGN_CSV_OPTIONAL_COLUMNS.join(", ")}`,
  ];
}

const SAMPLE_ROWS: Array<Record<(typeof CAMPAIGN_CSV_ALL_COLUMNS)[number], string>> =
  [
    {
      phone: "919876543210",
      name: "Rahul Sharma",
      company: "Acme Corp",
      email: "rahul@acme.example",
    },
    {
      phone: "919123456789",
      name: "Priya Patel",
      company: "Globex Industries",
      email: "priya@globex.example",
    },
  ];

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildCampaignSampleCsvContent(): string {
  const header = CAMPAIGN_CSV_ALL_COLUMNS.join(",");
  const lines = SAMPLE_ROWS.map((row) =>
    CAMPAIGN_CSV_ALL_COLUMNS.map((col) => escapeCsvCell(row[col])).join(",")
  );
  return [header, ...lines].join("\n") + "\n";
}

export const CAMPAIGN_SAMPLE_CSV_FILENAME = "campaign-recipients-sample.csv";

export function downloadCampaignSampleCsv(
  filename: string = CAMPAIGN_SAMPLE_CSV_FILENAME
): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([buildCampaignSampleCsvContent()], {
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