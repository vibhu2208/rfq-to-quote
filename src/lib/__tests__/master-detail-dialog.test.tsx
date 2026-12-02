/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from "vitest";
import { useEffect, useState } from "react";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MASTER_DETAIL_PANEL_MAX_REM,
  MasterDetailDialog,
  masterDetailPanelHorizontalBounds,
} from "@/components/master-detail-dialog";

function Harness({
  withContactInput = false,
}: {
  withContactInput?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open) {
      setLoading(true);
      setLoaded(false);
      return;
    }
    const t = setTimeout(() => {
      setLoading(false);
      setLoaded(true);
    }, 0);
    return () => clearTimeout(t);
  }, [open]);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open detail
      </button>
      <MasterDetailDialog
        open={open}
        title="Client"
        kind="client"
        data={
          loaded
            ? {
                a: 1,
                b: 2,
                c: 3,
                d: 4,
                e: 5,
                f: 6,
              }
            : {}
        }
        loading={loading}
        onClose={() => setOpen(false)}
      >
        {withContactInput ? (
          <label>
            Contact name
            <input data-testid="contact-name" placeholder="Contact name" />
          </label>
        ) : null}
        {loaded ? (
          <div data-testid="grown-content" className="space-y-2">
            {Array.from({ length: 12 }, (_, i) => (
              <p key={i}>Master field block {i + 1}</p>
            ))}
          </div>
        ) : null}
      </MasterDetailDialog>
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
  it("closes on Escape after data loads, including when contact input is focused", async () => {
    const user = userEvent.setup();
    render(<Harness withContactInput />);
    await user.click(screen.getByRole("button", { name: "Open detail" }));

    await waitFor(() => {
      expect(screen.getByTestId("grown-content")).toBeTruthy();
    });

    const input = screen.getByTestId("contact-name");
    await user.click(input);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("outside pointer-down and Escape still dismiss after three reopen cycles", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    for (let cycle = 0; cycle < 3; cycle++) {
      await user.click(screen.getByRole("button", { name: "Open detail" }));
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeTruthy();
      });

      const overlay = document.querySelector("[data-radix-dialog-overlay]");
      expect(overlay).toBeTruthy();
      await user.pointer({ target: overlay!, keys: "[MouseLeft]" });
      expect(screen.queryByRole("dialog")).toBeNull();

      await user.click(screen.getByRole("button", { name: "Open detail" }));
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeTruthy();
      });
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).toBeNull();
    }
  });

  it("does not close when clicking inside the panel", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open detail" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByText("Show empty fields"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});