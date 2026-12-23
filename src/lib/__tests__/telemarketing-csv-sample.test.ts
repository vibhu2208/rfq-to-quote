import { describe, expect, it } from "vitest";
import {
  buildTelemarketingSampleCsvContent,
  TELEMARKETING_CSV_OPTIONAL_COLUMNS,
  TELEMARKETING_CSV_SAMPLE_COLUMNS,
  telemarketingCsvColumnSpecLines,
} from "@/lib/telemarketing/telemarketing-csv-sample";

describe("telemarketing CSV sample helper", () => {
  it("documents required row fields and optional columns", () => {
    const lines = telemarketingCsvColumnSpecLines();
    expect(lines[0]).toMatch(/phone and\/or email/i);
    expect(lines[1]).toContain(TELEMARKETING_CSV_OPTIONAL_COLUMNS.join(", "));
  });

  it("builds a sample CSV with parser-supported headers", () => {
    const csv = buildTelemarketingSampleCsvContent();
    const [headerLine] = csv.trimEnd().split("\n");
    expect(headerLine).toBe(TELEMARKETING_CSV_SAMPLE_COLUMNS.join(","));
    expect(csv).toMatch(/9876543210/);
    expect(csv).toMatch(/rahul@acme\.example/);
  });
});