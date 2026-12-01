import { describe, expect, it } from "vitest";
import {
  MASTER_DETAIL_PANEL_MAX_REM,
  masterDetailEscapeShouldClose,
  masterDetailOutsidePanelClick,
  masterDetailPanelHorizontalBounds,
} from "@/components/master-detail-dialog";

describe("MasterDetailDialog overlay", () => {
  it("at 1280×800 the panel spans x 256–1024 (48rem cap, centered)", () => {
    expect(MASTER_DETAIL_PANEL_MAX_REM).toBe(48);
    const bounds = masterDetailPanelHorizontalBounds(1280);
    expect(bounds.width).toBe(768);
    expect(bounds.left).toBe(256);
    expect(bounds.right).toBe(1024);
  });

  it("closes when the click is outside the panel element", () => {
    const inner = { kind: "inner" };
    const panel = {
      contains: (node: unknown) => node === inner,
    } as unknown as Element;
    const outside = { kind: "outside" };

    expect(masterDetailOutsidePanelClick(outside, panel)).toBe(true);
    expect(masterDetailOutsidePanelClick(inner, panel)).toBe(false);
    expect(masterDetailOutsidePanelClick(null, panel)).toBe(false);
  });

  it("maps viewport points to inside vs outside the panel horizontally", () => {
    const { left, right } = masterDetailPanelHorizontalBounds(1280);
    expect(120).toBeLessThan(left);
    expect(900).toBeGreaterThanOrEqual(left);
    expect(900).toBeLessThanOrEqual(right);
    expect(950).toBeGreaterThanOrEqual(left);
    expect(950).toBeLessThanOrEqual(right);
  });
});

describe("MasterDetailDialog Escape", () => {
  it("always closes on Escape in capture phase unless defaultPrevented", () => {
    expect(masterDetailEscapeShouldClose("Escape")).toBe(true);
    expect(masterDetailEscapeShouldClose("Enter")).toBe(false);
    expect(masterDetailEscapeShouldClose("Escape", { defaultPrevented: true })).toBe(false);
  });
});