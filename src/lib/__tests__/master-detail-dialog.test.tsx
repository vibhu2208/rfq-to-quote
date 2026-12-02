/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import {
  MASTER_DETAIL_PANEL_MAX_REM,
  MasterDetailDialog,
  masterDetailPanelHorizontalBounds,
} from "@/components/master-detail-dialog";

function Harness({
  withInput = false,
  extraChildren,
}: {
  withInput?: boolean;
  extraChildren?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open detail
      </button>
      {open ? (
        <MasterDetailDialog
          open={open}
          title="Client"
          kind="client"
          data={{}}
          onClose={() => setOpen(false)}
        >
          {withInput ? (
            <label>
              Contact name
              <input data-testid="contact-name" />
            </label>
          ) : null}
          {extraChildren}
        </MasterDetailDialog>
      ) : null}
    </div>
  );
}

describe("MasterDetailDialog panel layout", () => {
  it("at 1280×800 the panel spans x 256–1024 (48rem cap, centered)", () => {
    expect(MASTER_DETAIL_PANEL_MAX_REM).toBe(48);
    const bounds = masterDetailPanelHorizontalBounds(1280);
    expect(bounds.width).toBe(768);
    expect(bounds.left).toBe(256);
    expect(bounds.right).toBe(1024);
  });
});

describe("MasterDetailDialog dismiss", () => {
  it("closes on Escape, pointer-down outside, and stays open on inside click", async () => {
    const user = userEvent.setup();

    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open detail" }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeTruthy();

    dialog.focus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Open detail" }));
    const overlay = document.querySelector("[data-radix-dialog-overlay]");
    expect(overlay).toBeTruthy();
    await user.pointer({ target: overlay!, keys: "[MouseLeft]" });
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Open detail" }));
    const dialog2 = screen.getByRole("dialog");
    await user.click(within(dialog2).getByText("Show empty fields"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closes on Escape when contact name input is focused", async () => {
    const user = userEvent.setup();
    render(<Harness withInput />);
    await user.click(screen.getByRole("button", { name: "Open detail" }));

    const input = screen.getByTestId("contact-name");
    await user.click(input);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("outside dismiss and Escape still work after reopening", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    for (let i = 0; i < 2; i++) {
      await user.click(screen.getByRole("button", { name: "Open detail" }));
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).toBeNull();
    }

    await user.click(screen.getByRole("button", { name: "Open detail" }));
    const overlay = document.querySelector("[data-radix-dialog-overlay]");
    await user.pointer({ target: overlay!, keys: "[MouseLeft]" });
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Open detail" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});