import { describe, expect, it } from "vitest";
import { mergeTelemarketingTextSearch } from "@/lib/telemarketing/list-query";
import {
  telemarketingPageTotalFromStatusGroups,
  telemarketingStatusCountsFromGroups,
} from "@/lib/telemarketing/contacts-list-query";

describe("mergeTelemarketingTextSearch", () => {
  it("ANDs scoped OR fields onto the list where without a separate id query", () => {
    const scoped = mergeTelemarketingTextSearch(
      { archivedAt: null, primaryContactId: null },
      "acme"
    );
    expect(scoped).toMatchObject({
      archivedAt: null,
      primaryContactId: null,
      AND: [
        {
          OR: [
            { name: { contains: "acme", mode: "insensitive" } },
            { company: { contains: "acme", mode: "insensitive" } },
            { phone: { contains: "acme", mode: "insensitive" } },
            { email: { contains: "acme", mode: "insensitive" } },
            { role: { contains: "acme", mode: "insensitive" } },
          ],
        },
      ],
    });
  });

  it("returns the input when q is blank", () => {
    const base = { archivedAt: null };
    expect(mergeTelemarketingTextSearch(base, "   ")).toBe(base);
  });
});

describe("telemarketingPageTotalFromStatusGroups", () => {
  const groups = [
    { callStatus: "NEW" as const, _count: { _all: 4 } },
    { callStatus: "NO_ACTION" as const, _count: { _all: 10 } },
  ];

  it("sums all statuses for ALL", () => {
    expect(telemarketingPageTotalFromStatusGroups(groups, "ALL")).toBe(14);
    expect(telemarketingPageTotalFromStatusGroups(groups, null)).toBe(14);
  });

  it("returns a single tab count when filtered by status", () => {
    expect(telemarketingPageTotalFromStatusGroups(groups, "NEW")).toBe(4);
  });
});

describe("telemarketingStatusCountsFromGroups", () => {
  it("builds ALL plus per-status counts", () => {
    expect(
      telemarketingStatusCountsFromGroups([
        { callStatus: "NEW", _count: { _all: 2 } },
        { callStatus: "NO_ACTION", _count: { _all: 3 } },
      ])
    ).toEqual({ ALL: 5, NEW: 2, NO_ACTION: 3 });
  });
});