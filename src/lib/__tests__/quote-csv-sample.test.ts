import { describe, expect, it } from "vitest";
import { parseQuoteSpreadsheet } from "@/lib/quote-csv";
import {
  buildQuoteSampleCsvContent,
  QUOTE_CSV_SAMPLE_COLUMNS,
} from "@/lib/quotes/quote-csv-sample";

describe("quote csv sample", () => {
  it("uses headers the spreadsheet parser accepts", () => {
    const parsed = parseQuoteSpreadsheet(
      buildQuoteSampleCsvContent(),
      "sample.csv"
    );
    expect(parsed.items.length).toBeGreaterThan(0);
    expect(QUOTE_CSV_SAMPLE_COLUMNS[0]).toBe("item");
    expect(parsed.items[0]?.productName).toMatch(/laptop/i);
  });
});