import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("GstWorkspace copy", () => {
  it('uses "15-character GSTIN" wording on the verify input', () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/components/gst-workspace.tsx"),
      "utf8"
    );
    expect(source).toContain('placeholder="15-character GSTIN"');
    expect(source).not.toMatch(/15-digit GSTIN/i);
  });

  it("shows seller GSTIN vs state mismatch warning banner", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/components/gst-workspace.tsx"),
      "utf8"
    );
    expect(source).toContain("sellerGstinStateMismatch");
    expect(source).toMatch(/Seller GSTIN vs state mismatch/);
    expect(source).toContain('role="alert"');
  });
});