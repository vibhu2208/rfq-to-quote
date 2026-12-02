import { describe, expect, it } from "vitest";
import {
  buildLeadWhere,
  parseLeadFiltersFromSearchParams,
} from "@/lib/leads/filters";

describe("lead stage filters", () => {
  it("ignores unknown stage query values", () => {
    const filters = parseLeadFiltersFromSearchParams(
      new URLSearchParams("stage=NEW&stage=NEW_LEAD")
    );
    expect(filters.stage).toEqual(["NEW_LEAD"]);
    expect(() => buildLeadWhere(filters)).not.toThrow();
    expect(buildLeadWhere(filters)).toEqual({
      AND: [{ archivedAt: null }, { leadStage: { in: ["NEW_LEAD"] } }],
    });
  });

  it("treats only invalid stage params as no stage filter", () => {
    const filters = parseLeadFiltersFromSearchParams(
      new URLSearchParams("stage=NEW")
    );
    expect(filters.stage).toBeUndefined();
    expect(buildLeadWhere(filters)).toEqual({ AND: [{ archivedAt: null }] });
  });
});