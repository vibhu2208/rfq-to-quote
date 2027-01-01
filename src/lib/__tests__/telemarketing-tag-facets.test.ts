import { describe, expect, it } from "vitest";
import {
  aggregateTelemarketingDistrictFacets,
  aggregateTelemarketingTagFacets,
  telemarketingTagFacetSearchParams,
} from "@/lib/telemarketing/tag-facets";
import {
  isTelemarketingBoardTag,
  isTelemarketingDistrictTag,
  partitionTelemarketingTags,
} from "@/lib/telemarketing/tag-groups";

describe("aggregateTelemarketingDistrictFacets", () => {
  it("returns only curated district tags, not boards or localities", () => {
    const facets = aggregateTelemarketingDistrictFacets([
      { tags: ["agra", "CBSE", "Vrindavan"] },
      { tags: ["Agra"] },
      { tags: ["Mathura & Kosi Kalan", "Mathura"] },
    ]);
    expect(facets.map((f) => f.tag).sort()).toEqual(["Agra", "Mathura"]);
    const agra = facets.find((f) => f.tag === "Agra");
    expect(agra?.count).toBe(2);
  });
});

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
    const { district, board, other } = partitionTelemarketingTags(options);
    expect(district.map((o) => o.tag)).toEqual(["Agra", "Noida"]);
    expect(board.map((o) => o.tag)).toEqual(["CBSE/ICSE", "icse"]);
    expect(other).toEqual([]);
  });
});

describe("isTelemarketingDistrictTag", () => {
  it("accepts curated district names", () => {
    for (const name of [
      "Agra",
      "Kasganj",
      "Mathura",
      "Aligarh",
      "Firozabad",
      "Hathras",
      "Etah",
    ]) {
      expect(isTelemarketingDistrictTag(name)).toBe(true);
    }
  });

  it("rejects board tags", () => {
    expect(isTelemarketingDistrictTag("CBSE")).toBe(false);
    expect(isTelemarketingDistrictTag("ICSE")).toBe(false);
    expect(isTelemarketingDistrictTag("UP Board")).toBe(false);
  });

  it("rejects QA tags, combined values, and localities", () => {
    for (const name of [
      "qa-tag-1",
      "Mathura & Kosi Kalan",
      "Kosi Kalan",
      "Vrindavan",
      "Civil Lines",
      "AMU",
      "Tundla (Railway)",
      "Aligarh Bypass / Talanagri",
      "Talanagri",
    ]) {
      expect(isTelemarketingDistrictTag(name)).toBe(false);
    }
  });
});

describe("partitionTelemarketingTags facets", () => {
  it("routes non-district tags to other and merges district counts case-insensitively", () => {
    const options = [
      { tag: "Agra", count: 2 },
      { tag: "agra", count: 3 },
      { tag: "CBSE", count: 10 },
      { tag: "qa-tag-1", count: 1 },
      { tag: "Vrindavan", count: 4 },
      { tag: "Mathura & Kosi Kalan", count: 2 },
    ];
    const { district, board, other } = partitionTelemarketingTags(options);
    expect(district).toEqual([{ tag: "Agra", count: 5 }]);
    expect(board.map((o) => o.tag)).toEqual(["CBSE"]);
    expect(other.map((o) => o.tag).sort()).toEqual(
      ["Mathura & Kosi Kalan", "qa-tag-1", "Vrindavan"].sort()
    );
  });
});