import { describe, expect, it } from "vitest";
import {
  buildLeadWhere,
  normalizeLeadPriorityQuery,
  parseLeadFiltersFromSearchParams,
} from "@/lib/leads/filters";

describe("lead priority filters", () => {
  it("normalizes Hot / URGENT query tokens to HOT", () => {
    expect(normalizeLeadPriorityQuery("Hot")).toBe("HOT");
    expect(normalizeLeadPriorityQuery("hot")).toBe("HOT");
    expect(normalizeLeadPriorityQuery("URGENT")).toBe("HOT");
    expect(normalizeLeadPriorityQuery("HIGH")).toBe("HIGH");
    expect(normalizeLeadPriorityQuery("nope")).toBeNull();
  });

  it("filters by HOT without throwing", () => {
    const filters = parseLeadFiltersFromSearchParams(
      new URLSearchParams("priority=HOT")
    );
    expect(filters.priority).toBe("HOT");
    expect(() => buildLeadWhere(filters)).not.toThrow();
    expect(buildLeadWhere(filters)).toEqual({
      AND: [{ archivedAt: null }, { priority: { in: ["HOT"] } }],
    });
  });

  it("ignores unknown priority query values", () => {
    const filters = parseLeadFiltersFromSearchParams(
      new URLSearchParams("priority=INVALID&priority=HIGH")
    );
    expect(filters.priority).toBe("HIGH");
    expect(buildLeadWhere(filters)).toEqual({
      AND: [{ archivedAt: null }, { priority: { in: ["HIGH"] } }],
    });
  });

  it("treats only invalid priority params as no priority filter", () => {
    const filters = parseLeadFiltersFromSearchParams(
      new URLSearchParams("priority=URGENCY")
    );
    expect(filters.priority).toBeUndefined();
    expect(buildLeadWhere(filters)).toEqual({ AND: [{ archivedAt: null }] });
  });
});