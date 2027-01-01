import { describe, expect, it } from "vitest";
import {
  leadsListBulkSelectionKey,
  quoteListBulkSelectionKey,
} from "@/lib/list-bulk-selection";
import type { QuoteListFilters } from "@/lib/quote-list";

const baseQuoteFilters: QuoteListFilters = {
  q: "",
  client: "",
  product: "",
  from: "",
  to: "",
  status: "",
  gst: "",
  assist: "",
  min: "",
  max: "",
  sort: "updated",
  dir: "desc",
  updatedFrom: "",
  source: "",
  owner: "",
  created: "",
  updatedAt: "",
  page: 2,
};

describe("quoteListBulkSelectionKey", () => {
  it("changes when GST filter changes but page is ignored", () => {
    const a = quoteListBulkSelectionKey(baseQuoteFilters);
    const b = quoteListBulkSelectionKey({ ...baseQuoteFilters, gst: "yes", page: 3 });
    expect(a).not.toBe(b);
    expect(quoteListBulkSelectionKey({ ...baseQuoteFilters, page: 9 })).toBe(a);
  });
});

describe("leadsListBulkSelectionKey", () => {
  it("changes when stage or sort changes but not skip offset", () => {
    const base = {
      take: 50,
      skip: 100,
      intakeKind: "all" as const,
      q: "",
      stage: "",
      priority: "",
      channel: "",
      assignedToUserId: "",
      category: "",
      datePreset: "all",
      dateFrom: "",
      dateTo: "",
      slaStatus: "",
      openRfq: false,
      sort: "created",
      dir: "desc" as const,
      includeCounts: false,
    };
    const key = leadsListBulkSelectionKey(base);
    expect(
      leadsListBulkSelectionKey({ ...base, skip: 0, take: 50 })
    ).toBe(key);
    expect(
      leadsListBulkSelectionKey({ ...base, stage: "DISQUALIFIED" })
    ).not.toBe(key);
    expect(
      leadsListBulkSelectionKey({ ...base, sort: "updated", dir: "asc" })
    ).not.toBe(key);
  });
});