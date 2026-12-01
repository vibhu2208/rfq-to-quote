import { describe, expect, it } from "vitest";
import { masterDetailOverlayClickShouldClose } from "@/components/master-detail-dialog";

describe("MasterDetailDialog overlay", () => {
  it("closes only when the backdrop element received the click", () => {
    const backdrop = {};
    const panel = {};

    expect(masterDetailOverlayClickShouldClose(backdrop, backdrop)).toBe(true);
    expect(masterDetailOverlayClickShouldClose(panel, backdrop)).toBe(false);
    expect(masterDetailOverlayClickShouldClose(null, backdrop)).toBe(false);
  });
});