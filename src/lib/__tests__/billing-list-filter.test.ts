import { describe, expect, it } from "vitest";
import {
  billingListMatchesSearch,
  billingListStatusCounts,
  billingListStatusLabel,
  billingListStatusMatchesFilter,
  billingListRowCountSummary,
  billingListToolbarClearFiltersVisible,
  filterBillingListRows,
  normalizeBillingListStatusKey,
  PROFORMA_LIST_STATUS_FILTERS,
  INVOICE_LIST_STATUS_FILTERS,
} from "@/lib/billing-list-filter";

const sampleProformaRows = [
  {
    number: "PF-1001",
    partyName: "Acme Corp",
    partyCode: "ACME",
    quoteNumber: "Q-42",
    displayStatus: "ISSUED",
  },
  {
    number: "PF-1002",
    partyName: "Beta Ltd",
    partyCode: "BETA",
    quoteNumber: null,
    displayStatus: "DRAFT",
  },
  {
    number: "PF-1003",
    partyName: "Gamma",
    partyCode: null,
    quoteNumber: "q-99",
    displayStatus: "CANCELLED",
  },
];

describe("billingListToolbarClearFiltersVisible", () => {
  it("shows toolbar clear only when filters are active and rows match", () => {
    expect(billingListToolbarClearFiltersVisible(false, 0)).toBe(false);
    expect(billingListToolbarClearFiltersVisible(true, 0)).toBe(false);
    expect(billingListToolbarClearFiltersVisible(true, 3)).toBe(true);
    expect(billingListToolbarClearFiltersVisible(false, 5)).toBe(false);
  });
});

describe("billing list status labels", () => {
  it("normalizes keys and formats sentence-case labels", () => {
    expect(normalizeBillingListStatusKey(" issued ")).toBe("ISSUED");
    expect(billingListStatusLabel("draft")).toBe("Draft");
    expect(billingListStatusLabel("PARTIALLY_PAID")).toBe("Partially paid");
    expect(billingListStatusLabel("ISSUED", "invoice")).toBe("Issued (unpaid)");
    expect(billingListStatusLabel("ISSUED", "proforma")).toBe("Issued");
  });
});

describe("billingListMatchesSearch", () => {
  it("matches number, party name, party code, and quote number case-insensitively", () => {
    expect(billingListMatchesSearch(sampleProformaRows[0], "pf-1001")).toBe(true);
    expect(billingListMatchesSearch(sampleProformaRows[0], "acme")).toBe(true);
    expect(billingListMatchesSearch(sampleProformaRows[0], "q-42")).toBe(true);
    expect(billingListMatchesSearch(sampleProformaRows[2], "Q-99")).toBe(true);
    expect(
      billingListMatchesSearch(
        { ...sampleProformaRows[0], partyGstin: "09AALCT9919K1ZR" },
        "09aalct9919k1zr"
      )
    ).toBe(true);
    expect(billingListMatchesSearch(sampleProformaRows[0], "nomatch")).toBe(false);
  });

  it("matches linked proforma numbers on invoice rows", () => {
    expect(
      billingListMatchesSearch(
        {
          number: "INV-1",
          partyName: "Acme",
          proformaNumber: "PF-900",
          displayStatus: "PAID",
        },
        "pf-900"
      )
    ).toBe(true);
  });
});

describe("billingListStatusMatchesFilter", () => {
  it("groups void with cancelled and partially paid with issued on invoices", () => {
    expect(billingListStatusMatchesFilter("VOID", "CANCELLED", "invoice")).toBe(true);
    expect(billingListStatusMatchesFilter("PARTIALLY_PAID", "ISSUED", "invoice")).toBe(true);
    expect(billingListStatusMatchesFilter("PAID", "ISSUED", "invoice")).toBe(false);
  });

  it("groups void with cancelled on proformas", () => {
    expect(billingListStatusMatchesFilter("VOID", "CANCELLED", "proforma")).toBe(true);
  });
});

describe("filterBillingListRows and counts", () => {
  it("filters proforma rows by search and status", () => {
    const issued = filterBillingListRows(sampleProformaRows, "", "ISSUED", "proforma");
    expect(issued.map((r) => r.number)).toEqual(["PF-1001"]);

    const searched = filterBillingListRows(sampleProformaRows, "beta", "ALL", "proforma");
    expect(searched).toHaveLength(1);
    expect(searched[0]?.number).toBe("PF-1002");
  });

  it("computes status pill counts from display status", () => {
    const counts = billingListStatusCounts(
      sampleProformaRows,
      PROFORMA_LIST_STATUS_FILTERS,
      "proforma"
    );
    expect(counts.ALL).toBe(3);
    expect(counts.DRAFT).toBe(1);
    expect(counts.ISSUED).toBe(1);
    expect(counts.CANCELLED).toBe(1);
  });

  it("counts invoice paid and issued buckets including partial payments", () => {
    const invoiceRows = [
      { number: "A", partyName: "X", displayStatus: "PAID" },
      { number: "B", partyName: "Y", displayStatus: "PARTIALLY_PAID" },
      { number: "C", partyName: "Z", displayStatus: "ISSUED" },
    ];
    const counts = billingListStatusCounts(
      invoiceRows,
      INVOICE_LIST_STATUS_FILTERS,
      "invoice"
    );
    expect(counts.PAID).toBe(1);
    expect(counts.ISSUED).toBe(2);
  });
});

describe("billingListRowCountSummary", () => {
  it("formats visible row counts", () => {
    expect(billingListRowCountSummary(3, 10, "proforma")).toBe(
      "Showing 3 of 10 proformas"
    );
    expect(billingListRowCountSummary(5, 5, "invoice")).toBe(
      "Showing 5 of 5 invoices"
    );
    expect(billingListRowCountSummary(0, 0, "invoice")).toBeNull();
  });
});