import { describe, expect, it } from "vitest";
import { telemarketingListUrlPath } from "@/lib/telemarketing/list-url";

describe("telemarketingListUrlPath", () => {
  it("includes q when set", () => {
    const params = new URLSearchParams();
    params.set("q", "QA bugfinder");
    expect(telemarketingListUrlPath(params)).toBe(
      "/telemarketing?q=QA+bugfinder"
    );
  });

  it("returns bare path when empty", () => {
    expect(telemarketingListUrlPath(new URLSearchParams())).toBe("/telemarketing");
  });
});