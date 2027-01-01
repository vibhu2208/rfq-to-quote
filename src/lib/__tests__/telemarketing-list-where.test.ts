import { describe, expect, it } from "vitest";
import { buildTelemarketingListWhere } from "@/lib/telemarketing/list-query";

describe("buildTelemarketingListWhere district filter", () => {
  it("uses district param as a curated tag filter (not mixed locality tags)", () => {
    const where = buildTelemarketingListWhere(
      new URLSearchParams("district=Agra&tag=ignored-locality")
    );
    expect(where).toMatchObject({
      tags: { array_contains: "Agra" },
    });
  });
});