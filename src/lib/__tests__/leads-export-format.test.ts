import { describe, expect, it } from "vitest";
import {
  csvEscape,
  formatLeadExportCreatedAt,
  formatLeadExportPriority,
  formatLeadExportQuote,
  formatLeadExportQuoteStatus,
} from "@/lib/leads/export-format";

describe("formatLeadExportCreatedAt", () => {
  it("formats UTC instants in IST matching the leads UI", () => {
    expect(
      formatLeadExportCreatedAt(new Date("2026-12-15T15:43:57.657Z"))
    ).toBe("15 Dec 2026, 9:13 PM");
  });

  it("rolls the calendar day in IST after 18:30 UTC", () => {
    expect(
      formatLeadExportCreatedAt(new Date("2026-12-15T18:30:00.000Z"))
    ).toBe("16 Dec 2026, 12:00 AM");
    expect(
      formatLeadExportCreatedAt(new Date("2026-12-15T20:00:00.000Z"))
    ).toBe("16 Dec 2026, 1:30 AM");
  });

  it("keeps the same IST calendar day at 13:00 UTC (6:30 PM IST)", () => {
    expect(
      formatLeadExportCreatedAt(new Date("2026-12-15T13:00:00.000Z"))
    ).toBe("15 Dec 2026, 6:30 PM");
  });
});

describe("formatLeadExportPriority", () => {
  it("maps lead priority enums to UI labels", () => {
    expect(formatLeadExportPriority("MEDIUM")).toBe("Medium");
    expect(formatLeadExportPriority("HOT")).toBe("Hot");
    expect(formatLeadExportPriority("HIGH")).toBe("High");
    expect(formatLeadExportPriority("LOW")).toBe("Low");
  });
});

describe("formatLeadExportQuoteStatus", () => {
  it("humanizes quote status enums like StatusBadge", () => {
    expect(formatLeadExportQuoteStatus("UNDER_NEGOTIATION")).toBe(
      "Under negotiation"
    );
    expect(formatLeadExportQuoteStatus("DRAFT")).toBe("Draft");
    expect(formatLeadExportQuoteStatus("SENT")).toBe("Sent");
    expect(formatLeadExportQuoteStatus("ACCEPTED")).toBe("Accepted");
    expect(formatLeadExportQuoteStatus("INVOICE_GENERATED")).toBe(
      "Invoice generated"
    );
  });

  it("falls back to the raw status for unknown values", () => {
    expect(formatLeadExportQuoteStatus("CUSTOM_STATUS")).toBe("Custom status");
  });
});

describe("formatLeadExportQuote", () => {
  it("combines quote number with a human-readable status", () => {
    expect(
      formatLeadExportQuote({
        quoteNumber: "Q-2026-0281",
        status: "UNDER_NEGOTIATION",
      })
    ).toBe("Q-2026-0281 (Under negotiation)");
  });
});

describe("csvEscape", () => {
  it("quotes values that contain commas", () => {
    expect(csvEscape("15 Dec 2026, 9:13 PM")).toBe(
      '"15 Dec 2026, 9:13 PM"'
    );
  });

  it("doubles embedded quotes", () => {
    expect(csvEscape('He said "hi"')).toBe('"He said ""hi"""');
  });

  it("leaves simple strings unquoted", () => {
    expect(csvEscape("Medium")).toBe("Medium");
  });
});