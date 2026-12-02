import { describe, expect, it } from "vitest";
import { shouldKeepLeadsListPlaceholder } from "@/hooks/use-leads-list";

describe("shouldKeepLeadsListPlaceholder", () => {
  const base = {
    datePreset: "all",
    sort: "created",
    dir: "desc" as const,
  };

  it("drops placeholder when date preset changes", () => {
    expect(
      shouldKeepLeadsListPlaceholder(
        { ...base, datePreset: "today" },
        { ...base, datePreset: "last7" }
      )
    ).toBe(false);
  });

  it("keeps placeholder when only page changes", () => {
    expect(
      shouldKeepLeadsListPlaceholder(
        { ...base, skip: 0 },
        { ...base, skip: 50 }
      )
    ).toBe(true);
  });

  it("drops placeholder when sort changes", () => {
    expect(
      shouldKeepLeadsListPlaceholder(
        { ...base, sort: "created" },
        { ...base, sort: "sla" }
      )
    ).toBe(false);
  });
});