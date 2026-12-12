import { describe, expect, it } from "vitest";
import { formatLedgerStatusLabel } from "@/lib/ledger-status-label";

describe("formatLedgerStatusLabel", () => {
  it("formats quote and invoice enum statuses in sentence case", () => {
    expect(formatLedgerStatusLabel("INVOICE_GENERATED")).toBe("Invoice generated");
    expect(formatLedgerStatusLabel("PARTIALLY_PAID")).toBe("Partially paid");
    expect(formatLedgerStatusLabel("ISSUED")).toBe("Issued");
    expect(formatLedgerStatusLabel("QUOTE_SENT")).toBe("Quote sent");
  });

  it("returns an em dash for empty values", () => {
    expect(formatLedgerStatusLabel("")).toBe("—");
    expect(formatLedgerStatusLabel(null)).toBe("—");
  });
});