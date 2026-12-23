import { describe, expect, it } from "vitest";
import {
  leadsActivityPopoverAfterDrawerOpen,
  shouldShowLeadsActivityPopover,
} from "@/lib/leads/activity-popover";

const samplePopover = {
  rowId: "lead-1",
  top: 100,
  left: 200,
  items: [
    {
      id: "act-1",
      type: "NOTE",
      title: "Called customer",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

describe("leads activity popover", () => {
  it("hides the popover while a lead drawer is open", () => {
    expect(shouldShowLeadsActivityPopover(samplePopover, "lead-1")).toBe(false);
    expect(shouldShowLeadsActivityPopover(samplePopover, "other-lead")).toBe(
      false
    );
    expect(shouldShowLeadsActivityPopover(samplePopover, null)).toBe(true);
    expect(shouldShowLeadsActivityPopover(null, null)).toBe(false);
  });

  it("clears popover state when opening the drawer", () => {
    expect(leadsActivityPopoverAfterDrawerOpen()).toBeNull();
  });
});