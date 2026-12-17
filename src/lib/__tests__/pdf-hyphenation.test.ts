import { describe, expect, it } from "vitest";
import {
  PDF_LONG_TOKEN_CHUNK,
  pdfHyphenationCallback,
} from "@/lib/pdf/fonts";

describe("pdfHyphenationCallback", () => {
  it("keeps short words and whitespace intact", () => {
    expect(pdfHyphenationCallback("widget")).toEqual(["widget"]);
    expect(pdfHyphenationCallback("well-known")).toEqual(["well-known"]);
    expect(pdfHyphenationCallback("   ")).toEqual(["   "]);
  });

  it("splits only overlong unbroken tokens into wrap-friendly chunks", () => {
    const token = "D".repeat(320);
    const parts = pdfHyphenationCallback(token);
    expect(parts.join("")).toBe(token);
    expect(parts.every((p) => p.length <= PDF_LONG_TOKEN_CHUNK)).toBe(true);
    expect(parts.length).toBe(Math.ceil(320 / PDF_LONG_TOKEN_CHUNK));
  });
});