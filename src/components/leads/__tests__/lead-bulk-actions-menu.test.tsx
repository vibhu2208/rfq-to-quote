/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LeadBulkActionsMenu } from "@/components/leads/lead-bulk-actions-menu";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("LeadBulkActionsMenu", () => {
  it("opens bulk tasks and assigns selected leads", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    const onToggle = vi.fn();

    render(
      <LeadBulkActionsMenu
        open
        selectedCount={2}
        busy={false}
        canAssign
        users={[{ id: "u1", name: "Riya Shah", email: "riya@example.com" }]}
        onToggle={onToggle}
        onAssign={onAssign}
        onStage={vi.fn()}
        onPriority={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByText("2 leads selected")).toBeTruthy();
    await user.click(screen.getByRole("menuitem", { name: /Riya Shah/i }));
    expect(onAssign).toHaveBeenCalledWith("u1");
  });

  it("disables bulk tasks until leads are selected", () => {
    render(
      <LeadBulkActionsMenu
        open
        selectedCount={0}
        busy={false}
        canAssign
        users={[]}
        onToggle={vi.fn()}
        onAssign={vi.fn()}
        onStage={vi.fn()}
        onPriority={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByText("Select leads first")).toBeTruthy();
    expect(
      (screen.getByRole("menuitem", { name: "Delete selected" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });
});
