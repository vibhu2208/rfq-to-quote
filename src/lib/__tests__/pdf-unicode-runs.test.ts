import { describe, expect, it } from "vitest";
import { splitPdfUnicodeRuns } from "@/lib/pdf/pdf-unicode-text";

describe("splitPdfUnicodeRuns", () => {
  it("splits Latin and Devanagari for mixed PDF fonts", () => {
    const runs = splitPdfUnicodeRuns("Widget — हिंदी test");
    expect(runs.map((r) => r.script)).toEqual(["latin", "devanagari", "latin"]);
    expect(runs.map((r) => r.text).join("")).toBe("Widget — हिंदी test");
  });
});