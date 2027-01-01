import { describe, expect, it } from "vitest";
import {
  QUOTE_LIST_COLUMN_STATUSES,
  QUOTE_LIST_STATUSES,
  normalizeQuoteListStatusParam,
  clampQuoteListPage,
  calendarDateQueryParamNeedsNormalize,
  parseQuoteListFilters,
  parseQuoteListMoneyParam,
  quoteListInvertedFilterMessage,
  quoteListMoneyParamNeedsNormalize,
  quoteListStatusParamNeedsNormalize,
  QUOTE_LIST_PAGE_SIZE,
  quoteListCsv,
  quoteListExportHref,
  quoteListFooterAggregateLabel,
  quoteListHasFilters,
  quoteListOrderBy,
  quoteListQuery,
  quoteListNextSort,
  quoteListShouldClientSort,
  quoteListSortQuery,
  quoteListDatePresetFromRange,
  quoteListDateRangeForPreset,
  quoteListWhere,
  shouldSyncDebouncedQuoteFilterFromUrl,
  sortQuoteListRows,
  type QuoteListRowSortable,
} from "@/lib/quote-list";

describe("quoteListWhere", () => {
  it("searches quote name, number, client, and product from a single q", () => {
    const where = quoteListWhere(
      parseQuoteListFilters({ q: "testing" }),
    ) as { AND: Array<{ OR?: unknown[] }> };

    expect(where.AND).toHaveLength(1);
    const or = where.AND[0]?.OR ?? [];
    expect(or).toEqual(
      expect.arrayContaining([
        { quoteNumber: { contains: "testing", mode: "insensitive" } },
        { quoteName: { contains: "testing", mode: "insensitive" } },
        { buyerCompany: { contains: "testing", mode: "insensitive" } },
        expect.objectContaining({ lineItems: expect.any(Object) }),
      ]),
    );
  });

  it("does not treat an empty search as a filter", () => {
    const filters = parseQuoteListFilters({ q: "  " });
    expect(quoteListHasFilters(filters)).toBe(false);
    expect(quoteListWhere(filters)).toEqual({});
  });
});

describe("quoteListFooterAggregateLabel", () => {
  it('uses "Total value" when no list filters are active', () => {
    expect(quoteListFooterAggregateLabel(false)).toBe("Total value");
    expect(
      quoteListFooterAggregateLabel(
        quoteListHasFilters(parseQuoteListFilters({ sort: "total", dir: "desc", page: "2" }))
      )
    ).toBe("Total value");
  });

  it('uses "Filtered value" when any list filter is active', () => {
    expect(
      quoteListFooterAggregateLabel(
        quoteListHasFilters(parseQuoteListFilters({ status: "DRAFT" }))
      )
    ).toBe("Filtered value");
  });
});

describe("quoteListWhere continued", () => {
  it("filters by client and grand total range", () => {
    const filters = parseQuoteListFilters({
      client: "Acme",
      min: "1000",
      max: "5000",
    });
    expect(quoteListHasFilters(filters)).toBe(true);
    const where = quoteListWhere(filters) as {
      AND: Array<Record<string, unknown>>;
    };
    expect(where.AND).toEqual(
      expect.arrayContaining([
        {
          OR: [
            { buyerCompany: { contains: "Acme", mode: "insensitive" } },
            { buyerName: { contains: "Acme", mode: "insensitive" } },
            { buyerGstin: { contains: "Acme", mode: "insensitive" } },
          ],
        },
        { grandTotal: { gte: 1000, lte: 5000 } },
      ])
    );
  });

  it("ignores an unknown sort and paginates in pages of 25", () => {
    expect(parseQuoteListFilters({ sort: "nope", dir: "asc" }).sort).toBe("");
    expect(QUOTE_LIST_PAGE_SIZE).toBe(25);
    expect(quoteListOrderBy(parseQuoteListFilters({ sort: "total", dir: "asc" }))).toEqual([
      { grandTotal: "asc" },
      { updatedAt: "desc" },
      { id: "asc" },
    ]);
    expect(quoteListOrderBy(parseQuoteListFilters({ sort: "updated", dir: "desc" }))).toEqual([
      { updatedAt: "desc" },
      { id: "asc" },
    ]);
    expect(quoteListOrderBy(parseQuoteListFilters({}))).toEqual([
      { updatedAt: "desc" },
      { id: "asc" },
    ]);
    expect(quoteListOrderBy(parseQuoteListFilters({ sort: "number", dir: "desc" }))).toEqual([
      { createdAt: "desc" },
      { id: "asc" },
    ]);
    expect(quoteListOrderBy(parseQuoteListFilters({ sort: "number", dir: "asc" }))).toEqual([
      { createdAt: "asc" },
      { id: "asc" },
    ]);
    expect(quoteListSortQuery(parseQuoteListFilters({}), "updated")).toBe(
      "/quotes?sort=updated&dir=desc"
    );
  });

  it("builds sort and export links without dropping filters", () => {
    const filters = parseQuoteListFilters({ q: "panel", sort: "buyer", dir: "asc", page: "3" });
    expect(quoteListQuery(filters, 2)).toBe("/quotes?q=panel&sort=buyer&dir=asc&page=2");
    expect(quoteListSortQuery(filters, "total")).toBe(
      "/quotes?q=panel&sort=total&dir=desc"
    );
    expect(quoteListExportHref(filters)).toBe(
      "/api/quotes/export?q=panel&sort=buyer&dir=asc"
    );
  });

  it("clamps out-of-range list pages against total", () => {
    expect(clampQuoteListPage(99, 100, 25)).toBe(4);
    expect(clampQuoteListPage(2, 100, 25)).toBe(2);
    expect(clampQuoteListPage(99, 0, 25)).toBe(1);
  });

  it("drops invalid min and max query params", () => {
    expect(parseQuoteListMoneyParam("1000")).toBe("1000");
    expect(parseQuoteListMoneyParam("0")).toBe("0");
    expect(parseQuoteListMoneyParam("abc")).toBe("");
    expect(parseQuoteListMoneyParam("-1")).toBe("");
    expect(parseQuoteListFilters({ min: "abc", max: "NaN" })).toMatchObject({
      min: "",
      max: "",
    });
    expect(quoteListHasFilters(parseQuoteListFilters({ status: "SENT", min: "abc" }))).toBe(
      true
    );
    expect(
      quoteListMoneyParamNeedsNormalize("abc", parseQuoteListMoneyParam("abc"))
    ).toBe(true);
    expect(quoteListMoneyParamNeedsNormalize("1000", "1000")).toBe(false);
    expect(
      quoteListQuery(parseQuoteListFilters({ status: "SENT", min: "abc" }))
    ).toBe("/quotes?status=SENT");
  });

  it("drops invalid from and to query params", () => {
    expect(parseQuoteListFilters({ from: "not-a-date", to: "2026-02-30" })).toMatchObject({
      from: "",
      to: "",
    });
    expect(
      calendarDateQueryParamNeedsNormalize(
        "not-a-date",
        parseQuoteListFilters({ from: "not-a-date" }).from
      )
    ).toBe(true);
    expect(
      quoteListQuery(parseQuoteListFilters({ from: "bad", to: "2026-11-01", q: "x" }))
    ).toBe("/quotes?q=x&to=2026-11-01");
  });

  it("detects inverted money and date ranges for empty-state copy", () => {
    expect(
      quoteListInvertedFilterMessage({ min: "5000", max: "1000", from: "", to: "" })
    ).toMatch(/Min ₹ is greater than Max ₹/);
    expect(
      quoteListInvertedFilterMessage({
        min: "",
        max: "",
        from: "2026-12-01",
        to: "2026-11-01",
      })
    ).toMatch(/Start date is after end date/);
    expect(
      quoteListInvertedFilterMessage({
        min: "100",
        max: "500",
        from: "2026-11-01",
        to: "2026-12-01",
      })
    ).toBeNull();
  });

  it("drops unknown status params from filters and export query", () => {
    expect(quoteListStatusParamNeedsNormalize("INVALID")).toBe(true);
    expect(quoteListStatusParamNeedsNormalize("SENT,VIEWED")).toBe(false);
    expect(normalizeQuoteListStatusParam("INVALID")).toBe("");
    expect(parseQuoteListFilters({ status: "INVALID" }).status).toBe("");
    expect(quoteListHasFilters(parseQuoteListFilters({ status: "INVALID" }))).toBe(
      false
    );
    expect(
      quoteListExportHref(parseQuoteListFilters({ status: "INVALID", q: "x" }))
    ).toBe("/api/quotes/export?q=x");
    const mixed = parseQuoteListFilters({ status: "SENT,INVALID,VIEWED" });
    expect(mixed.status).toBe("SENT,VIEWED");
  });

  it("exposes every quote status in the column filter (KAN-348)", () => {
    const filterValues = new Set(QUOTE_LIST_COLUMN_STATUSES.map((row) => row.value));
    for (const status of QUOTE_LIST_STATUSES) {
      expect(filterValues.has(status)).toBe(true);
    }
    const invoice = QUOTE_LIST_COLUMN_STATUSES.find((r) => r.value === "INVOICE_GENERATED");
    expect(invoice?.label).toBe("Invoice generated");
  });

  it("filters a comma-separated status list and an updated-from bound", () => {
    const filters = parseQuoteListFilters({
      status: "SENT,VIEWED",
      updatedFrom: "2026-11-01",
    });
    expect(quoteListHasFilters(filters)).toBe(true);
    expect(quoteListWhere(filters)).toEqual({
      AND: [
        { status: { in: ["SENT", "VIEWED"] } },
        { updatedAt: { gte: new Date("2026-11-01T00:00:00") } },
      ],
    });
  });

  it("filters from/to on updatedAt (matches list Updated column)", () => {
    const filters = parseQuoteListFilters({
      from: "2026-12-01",
      to: "2026-12-18",
    });
    expect(quoteListWhere(filters)).toEqual({
      AND: [
        {
          updatedAt: {
            gte: new Date("2026-12-01T00:00:00"),
            lte: new Date("2026-12-18T23:59:59.999"),
          },
        },
      ],
    });
  });
});

describe("quoteListShouldClientSort", () => {
  it("reorders on the client only when the full match set fits one page", () => {
    expect(quoteListShouldClientSort(0, 0)).toBe(false);
    expect(quoteListShouldClientSort(25, 25)).toBe(true);
    expect(quoteListShouldClientSort(20, 20)).toBe(true);
    expect(quoteListShouldClientSort(237, 25)).toBe(false);
    expect(quoteListShouldClientSort(26, 25)).toBe(false);
  });
});

describe("sortQuoteListRows", () => {
  const rows: QuoteListRowSortable[] = [
    {
      id: "c",
      quoteNumber: "Q-3",
      buyerCompany: "Beta",
      buyerName: "",
      status: "SENT",
      updatedAt: "2026-01-03T00:00:00.000Z",
      grandTotal: 200,
      createdAt: "2026-01-03T00:00:00.000Z",
    },
    {
      id: "a",
      quoteNumber: "Q-1",
      buyerCompany: "Alpha",
      buyerName: "",
      status: "DRAFT",
      updatedAt: "2026-01-01T00:00:00.000Z",
      grandTotal: 50,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "b",
      quoteNumber: "Q-2",
      buyerCompany: "Acme",
      buyerName: "Bob",
      status: "ACCEPTED",
      updatedAt: "2026-01-02T00:00:00.000Z",
      grandTotal: 150,
      createdAt: "2026-01-02T00:00:00.000Z",
    },
  ];

  it("sorts totals descending with stable id tie-break", () => {
    const sorted = sortQuoteListRows(rows, { sort: "total", dir: "desc" }).map((r) => r.id);
    expect(sorted).toEqual(["c", "b", "a"]);
  });

  it("sorts buyer ascending using company or name", () => {
    const sorted = sortQuoteListRows(rows, { sort: "buyer", dir: "asc" }).map((r) => r.id);
    expect(sorted).toEqual(["b", "a", "c"]);
  });

  it("defaults to updated desc when no sort param", () => {
    const sorted = sortQuoteListRows(rows, { sort: "", dir: "asc" }).map((r) => r.id);
    expect(sorted).toEqual(["c", "b", "a"]);
  });

  it("quoteListNextSort toggles direction when the column is already active", () => {
    expect(quoteListNextSort(parseQuoteListFilters({ sort: "total", dir: "desc" }), "total")).toEqual(
      { sort: "total", dir: "asc" }
    );
    expect(quoteListNextSort(parseQuoteListFilters({}), "updated")).toEqual({
      sort: "updated",
      dir: "desc",
    });
  });
});

describe("quoteListCsv", () => {
  it("quotes commas in the buyer name", () => {
    const csv = quoteListCsv([
      {
        quoteNumber: "Q-1",
        quoteName: "Site, phase 1",
        buyer: "Acme, Indore",
        status: "DRAFT",
        updated: "2026-11-12",
        grandTotal: 106023,
        withGst: true,
      },
    ]);
    expect(csv.split("\n")[0]).toBe("Quote,Name,Buyer,Status,Updated,Total,GST");
    expect(csv).toContain('"Acme, Indore"');
    expect(csv).toContain("106023");
  });

  it("neutralizes spreadsheet formulas in text cells", () => {
    const csv = quoteListCsv([
      {
        quoteNumber: "Q-1",
        quoteName: "=1+1",
        buyer: "+cmd|' /C calc'!A0",
        status: "DRAFT",
        updated: "2026-11-12",
        grandTotal: 10,
        withGst: false,
      },
    ]);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain("'+cmd");
    expect(csv).not.toContain(",=1+1,");
  });
});

describe("resolveQuoteListUrlEcho", () => {
  it("acks our own navigation without touching inputs", async () => {
    const { resolveQuoteListUrlEcho } = await import("@/lib/quote-list-debounced-nav");
    expect(
      resolveQuoteListUrlEcho(
        parseQuoteListFilters({ q: "acme" }),
        { q: "acme", client: "", min: "", max: "" },
        { generation: 2, href: "/quotes?q=acme" },
        2
      )
    ).toBe("ack_own");
  });

  it("recommits when a stale navigation echo arrives", async () => {
    const { resolveQuoteListUrlEcho, quoteListHrefForTextFilters } = await import(
      "@/lib/quote-list-debounced-nav"
    );
    const filters = parseQuoteListFilters({ q: "QA bugfinder" });
    const href = quoteListHrefForTextFilters(filters, {
      q: "r87",
      client: "",
      min: "",
      max: "",
    });
    expect(
      resolveQuoteListUrlEcho(
        parseQuoteListFilters({ q: "QA bugfinder" }),
        { q: "r87", client: "", min: "", max: "" },
        { generation: 1, href: "/quotes?q=QA+bugfinder" },
        3
      )
    ).toBe("stale_recommit");
    expect(href).toContain("q=r87");
  });
});

describe("shouldSyncDebouncedQuoteFilterFromUrl", () => {
  it("rejects a late echo while the user typed ahead of debounce", () => {
    expect(
      shouldSyncDebouncedQuoteFilterFromUrl({
        urlValue: "QA bugfinder",
        localValue: "r87",
        lastPushedValue: "QA bugfinder",
        isFocused: true,
        debouncePending: true,
        awaitingUrlCatchUp: false,
      })
    ).toBe(false);
  });

  it("rejects a router value that lags the latest pushed local text", () => {
    expect(
      shouldSyncDebouncedQuoteFilterFromUrl({
        urlValue: "QA bugfinder",
        localValue: "r87",
        lastPushedValue: "r87",
        isFocused: false,
        debouncePending: false,
        awaitingUrlCatchUp: true,
      })
    ).toBe(false);
  });

  it("maps All time, Today, 7 days, 30 days, and 4 months onto IST dates", () => {
    const now = new Date("2026-12-24T06:00:00.000Z");
    expect(quoteListDateRangeForPreset("all", now)).toEqual({ from: "", to: "" });
    expect(quoteListDateRangeForPreset("today", now)).toEqual({
      from: "2026-12-24",
      to: "2026-12-24",
    });
    expect(quoteListDateRangeForPreset("last7", now)).toEqual({
      from: "2026-12-18",
      to: "2026-12-24",
    });
    expect(quoteListDateRangeForPreset("last30", now)).toEqual({
      from: "2026-11-25",
      to: "2026-12-24",
    });
    expect(quoteListDateRangeForPreset("last4months", now)).toEqual({
      from: "2026-08-24",
      to: "2026-12-24",
    });
    expect(quoteListDatePresetFromRange("2026-12-18", "2026-12-24", now)).toBe("last7");
    expect(quoteListDatePresetFromRange("2026-12-01", "2026-12-10", now)).toBe("custom");
    expect(quoteListDatePresetFromRange("", "", now)).toBe("all");
  });

describe("quote list column filters", () => {
  it("parses source, created, and updated datetime params and drops invalid tokens", () => {
    expect(
      parseQuoteListFilters({
        source: "WHATSAPP,NOPE,EMAIL",
        created: "2026-12-24T03:53",
        updatedAt: "not-a-datetime",
      })
    ).toMatchObject({
      source: "WHATSAPP,EMAIL",
      created: "2026-12-24T03:53",
      updatedAt: "",
    });
    expect(
      quoteListQuery(
        parseQuoteListFilters({
          source: "WHATSAPP,EMAIL",
          created: "2026-12-24T03:53",
          updatedAt: "2026-12-24T04:10",
          status: "DRAFT",
        })
      )
    ).toBe(
      "/quotes?status=DRAFT&source=WHATSAPP%2CEMAIL&created=2026-12-24T03%3A53&updatedAt=2026-12-24T04%3A10"
    );
    expect(
      quoteListHasFilters(
        parseQuoteListFilters({ source: "MANUAL_ENTRY" })
      )
    ).toBe(true);
    expect(
      quoteListHasFilters(parseQuoteListFilters({ created: "2026-12-24T03:53" }))
    ).toBe(true);
  });

  it("filters by selected sources and created/updated datetimes in IST", () => {
    const filters = parseQuoteListFilters({
      source: "WHATSAPP,MANUAL",
      created: "2026-12-24T03:53",
      updatedAt: "2026-12-24T04:10",
    });
    expect(quoteListWhere(filters)).toEqual({
      AND: [
        { source: { in: ["WHATSAPP", "MANUAL"] } },
        { createdAt: { gte: new Date("2026-12-23T22:23:00.000Z") } },
        { updatedAt: { gte: new Date("2026-12-23T22:40:00.000Z") } },
      ],
    });
  });

  it("keeps column filters when sorting", () => {
    const filters = parseQuoteListFilters({
      source: "EMAIL",
      created: "2026-12-24T03:53",
      sort: "number",
      dir: "asc",
    });
    expect(quoteListSortQuery(filters, "total")).toBe(
      "/quotes?sort=total&dir=desc&source=EMAIL&created=2026-12-24T03%3A53"
    );
  });
});

  it("adopts URL text from back/forward navigation", () => {
    expect(
      shouldSyncDebouncedQuoteFilterFromUrl({
        urlValue: "acme",
        localValue: "r87",
        lastPushedValue: "r87",
        isFocused: false,
        debouncePending: false,
        awaitingUrlCatchUp: false,
      })
    ).toBe(true);
  });
});
