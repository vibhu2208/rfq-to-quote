import { describe, expect, it } from "vitest";
import {
  dialogBackdropMouseEventShouldDismiss,
  escapeKeyShouldDismissDialog,
} from "@/lib/dialog-dismiss";

describe("dialog dismiss helpers", () => {
  it("closes on Escape unless defaultPrevented", () => {
    expect(escapeKeyShouldDismissDialog({ key: "Escape", defaultPrevented: false } as KeyboardEvent)).toBe(
      true
    );
    expect(escapeKeyShouldDismissDialog({ key: "Escape", defaultPrevented: true } as KeyboardEvent)).toBe(
      false
    );
    expect(escapeKeyShouldDismissDialog({ key: "Enter", defaultPrevented: false } as KeyboardEvent)).toBe(
      false
    );
  });

  it("backdrop dismisses only when the overlay itself was the target", () => {
    const backdrop = {};
    const panel = {};
    expect(
      dialogBackdropMouseEventShouldDismiss({
        target: backdrop,
        currentTarget: backdrop,
      })
    ).toBe(true);
    expect(
      dialogBackdropMouseEventShouldDismiss({
        target: panel,
        currentTarget: backdrop,
      })
    ).toBe(false);
  });
});