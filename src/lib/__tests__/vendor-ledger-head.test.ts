import { describe, expect, it } from "vitest";
import { classifyVendorLedgerHead } from "@/lib/vendor-ledger-head";

describe("classifyVendorLedgerHead", () => {
  it("flags known books ledger heads", () => {
    expect(classifyVendorLedgerHead("ACCOUNTING CHARGES")).toBe(true);
    expect(classifyVendorLedgerHead("ACCRUED INTEREST ON FDR")).toBe(true);
    expect(classifyVendorLedgerHead("LATE DELIVERY / PAYMENT CHARGES")).toBe(true);
    expect(classifyVendorLedgerHead("ROUND OFF")).toBe(true);
  });

  it("does not hide likely real suppliers", () => {
    expect(classifyVendorLedgerHead("Acme Power Solutions Private Limited")).toBe(false);
    expect(classifyVendorLedgerHead("Interest Traders LLP")).toBe(false);
  });
});