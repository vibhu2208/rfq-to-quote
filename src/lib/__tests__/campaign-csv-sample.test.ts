import { describe, expect, it } from "vitest";
import {
  buildCampaignSampleCsvContent,
  CAMPAIGN_CSV_ALL_COLUMNS,
  CAMPAIGN_CSV_REQUIRED_COLUMN,
  campaignCsvColumnSpecLines,
} from "@/lib/campaigns/campaign-csv-sample";

describe("campaign CSV sample helper", () => {
  it("documents required and optional columns", () => {
    const lines = campaignCsvColumnSpecLines();
    expect(lines[0]).toContain(CAMPAIGN_CSV_REQUIRED_COLUMN);
    expect(lines[1]).toMatch(/name/);
    expect(lines[1]).toMatch(/company/);
    expect(lines[1]).toMatch(/email/);
  });

  it("builds a sample CSV with exact supported headers", () => {
    const csv = buildCampaignSampleCsvContent();
    const [headerLine] = csv.trimEnd().split("\n");
    expect(headerLine).toBe(CAMPAIGN_CSV_ALL_COLUMNS.join(","));
    expect(csv).toMatch(/919876543210/);
    expect(csv).toMatch(/rahul@acme\.example/);
  });
});