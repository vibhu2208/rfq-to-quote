import { describe, expect, it } from "vitest";
import { formatCategoryDisplayLabel } from "@/lib/categories";

describe("formatCategoryDisplayLabel", () => {
  it("trims trailing dashes without changing the stored category value semantics", () => {
    const raw = "CAMERA- Philips-";
    expect(formatCategoryDisplayLabel(raw)).toBe("CAMERA- Philips");
    expect(raw).toBe("CAMERA- Philips-");
  });

  it("trims trailing dash runs and spaces", () => {
    expect(formatCategoryDisplayLabel("SOUND-SPEAKERS-AHUJA-")).toBe(
      "SOUND-SPEAKERS-AHUJA"
    );
    expect(formatCategoryDisplayLabel("NETWORKING ")).toBe("NETWORKING");
  });

  it("leaves categories without trailing punctuation unchanged", () => {
    expect(formatCategoryDisplayLabel("LAPTOP")).toBe("LAPTOP");
  });
});