import { describe, expect, it } from "vitest";
import {
  aggregateTelemarketingTagFacets,
  telemarketingTagFacetSearchParams,
} from "@/lib/telemarketing/tag-facets";
import {
  isTelemarketingBoardTag,
  partitionTelemarketingTags,
} from "@/lib/telemarketing/tag-groups";

describe("aggregateTelemarketingTagFacets", () => {
  it("counts each tag once per contact across the full row set", () => {
    const tags = aggregateTelemarketingTagFacets([
      { tags: ["agra", "cbse"] },
      { tags: ["agra"] },
      { tags: ["noida"] },
    ]);
    expect(tags).toEqual([
      { tag: "agra", count: 2 },
      { tag: "cbse", count: 1 },
      { tag: "noida", count: 1 },
    ]);
  });
});

describe("telemarketingTagFacetSearchParams", () => {
  it("drops pagination, sort, and active tag filter", () => {
    const next = telemarketingTagFacetSearchParams(
      new URLSearchParams(
        "q=school&status=NEW&tag=agra&skip=50&take=50&sort=desc&sortBy=company"
      )
    );
    expect(next.get("q")).toBe("school");
    expect(next.get("status")).toBe("NEW");
    expect(next.has("tag")).toBe(false);
    expect(next.has("skip")).toBe(false);
    expect(next.has("take")).toBe(false);
    expect(next.has("sort")).toBe(false);
    expect(next.has("sortBy")).toBe(false);
  });
});

describe("telemarketing tag facet partition", () => {
  it("treats composite board strings as boards, not districts", () => {
    expect(isTelemarketingBoardTag("CBSE/ICSE")).toBe(true);
    expect(isTelemarketingBoardTag("ICSE/ISC")).toBe(true);
    expect(isTelemarketingBoardTag("ISC")).toBe(true);
    expect(isTelemarketingBoardTag("CBSE Unit")).toBe(true);
    expect(isTelemarketingBoardTag("Greater Noida")).toBe(false);
    expect(isTelemarketingBoardTag("agra")).toBe(false);
  });

  it("partitions aggregated options into district vs board lists", () => {
    const options = [
      { tag: "agra", count: 12 },
      { tag: "CBSE/ICSE", count: 40 },
      { tag: "icse", count: 8 },
      { tag: "noida", count: 3 },
    ];
    const { district, board } = partitionTelemarketingTags(options);
    expect(district.map((o) => o.tag)).toEqual(["agra", "noida"]);
    expect(board.map((o) => o.tag)).toEqual(["CBSE/ICSE", "icse"]);
  });
});