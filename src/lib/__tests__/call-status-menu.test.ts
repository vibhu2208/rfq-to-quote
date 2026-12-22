import { describe, expect, it } from "vitest";
import { callStatusMenuCoords } from "@/lib/telemarketing/call-status-menu";

describe("callStatusMenuCoords", () => {
  it("opens below the trigger when there is room", () => {
    const coords = callStatusMenuCoords(
      { top: 80, bottom: 110, left: 40, right: 180 },
      { width: 800, height: 700 }
    );
    expect(coords.openUp).toBe(false);
    expect(coords.top).toBe(114);
    expect(coords.left).toBe(40);
  });

  it("flips above the trigger when the menu would overflow the viewport", () => {
    const coords = callStatusMenuCoords(
      { top: 520, bottom: 550, left: 40, right: 180 },
      { width: 800, height: 600 }
    );
    expect(coords.openUp).toBe(true);
    expect(coords.top).toBeLessThan(520);
  });

  it("keeps the menu inside the right edge of the viewport", () => {
    const coords = callStatusMenuCoords(
      { top: 80, bottom: 110, left: 760, right: 790 },
      { width: 800, height: 700 }
    );
    expect(coords.left).toBeLessThanOrEqual(800 - 208 - 8);
  });
});
