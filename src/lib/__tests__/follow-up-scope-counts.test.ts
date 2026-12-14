import { describe, expect, it } from "vitest";
import { followUpScopeCountsFromRow } from "@/lib/leads/follow-ups";

describe("followUpScopeCountsFromRow", () => {
  it("coerces bigint aggregates to numbers", () => {
    expect(
      followUpScopeCountsFromRow({
        pending: 4n,
        today: 1n,
        overdue: 2n,
        all: 10n,
      })
    ).toEqual({ pending: 4, today: 1, overdue: 2, all: 10 });
  });

  it("defaults empty rows to zero", () => {
    expect(
      followUpScopeCountsFromRow({
        pending: 0,
        today: 0,
        overdue: 0,
        all: 0,
      })
    ).toEqual({ pending: 0, today: 0, overdue: 0, all: 0 });
  });
});