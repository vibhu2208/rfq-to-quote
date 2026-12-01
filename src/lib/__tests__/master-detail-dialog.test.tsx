/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import {
  MASTER_DETAIL_PANEL_MAX_REM,
  MasterDetailDialog,
  masterDetailEscapeShouldClose,
  masterDetailOutsidePanelClick,
  masterDetailPanelHorizontalBounds,
} from "@/components/master-detail-dialog";

function renderDialog(onClose: () => void, extra?: { loading?: boolean; children?: React.ReactNode }) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(
      <MasterDetailDialog
        title="Client"
        kind="client"
        data={{}}
        loading={extra?.loading}
        onClose={onClose}
      >
        {extra?.children}
      </MasterDetailDialog>
    );
  });
  return {
    host,
    root,
    panel: document.querySelector('[role="dialog"]') as HTMLDivElement | null,
    overlay: host.querySelector(".fixed.inset-0") as HTMLDivElement | null,
    cleanup: () => {
      root.unmount();
      host.remove();
    },
  };
}

describe("MasterDetailDialog overlay", () => {
  it("at 1280×800 the panel spans x 256–1024 (48rem cap, centered)", () => {
    expect(MASTER_DETAIL_PANEL_MAX_REM).toBe(48);
    const bounds = masterDetailPanelHorizontalBounds(1280);
    expect(bounds.width).toBe(768);
    expect(bounds.left).toBe(256);
    expect(bounds.right).toBe(1024);
  });

  it("outside click is detected relative to the live panel node", () => {
    const panel = document.createElement("div");
    const inner = document.createElement("span");
    panel.appendChild(inner);
    expect(masterDetailOutsidePanelClick(panel, panel)).toBe(false);
    expect(masterDetailOutsidePanelClick(inner, panel)).toBe(false);
    expect(masterDetailOutsidePanelClick(document.body, panel)).toBe(true);
  });

  it("closes from overlay click, Escape, and reopen after content grows", () => {
    const onClose = vi.fn();
    const first = renderDialog(onClose, {
      loading: true,
      children: <p data-testid="stub">stub</p>,
    });

    expect(first.panel).toBeTruthy();
    act(() => {
      first.overlay?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true })
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    first.cleanup();

    const onClose2 = vi.fn();
    const second = renderDialog(onClose2, {
      children: (
        <>
          <p data-testid="block-a">a</p>
          <p data-testid="block-b">b</p>
          <p data-testid="block-c">c</p>
        </>
      ),
    });

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      );
    });
    expect(onClose2).toHaveBeenCalledTimes(1);
    second.cleanup();

    const onClose3 = vi.fn();
    const third = renderDialog(onClose3);
    act(() => {
      third.overlay?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true })
      );
    });
    expect(onClose3).toHaveBeenCalledTimes(1);
    third.cleanup();
  });

  it("calls onClose when Escape is pressed from a focused input (capture listener)", () => {
    const onClose = vi.fn();
    const { panel, cleanup } = renderDialog(onClose, {
      children: <input data-testid="inner-input" />,
    });

    const input = document.querySelector("[data-testid=inner-input]") as HTMLInputElement;
    input?.focus();
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(panel?.contains(input)).toBe(true);

    cleanup();
  });

  it("does not close when the panel receives the click", () => {
    const onClose = vi.fn();
    const { panel, cleanup } = renderDialog(onClose);
    act(() => {
      panel?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
    cleanup();
  });
});

describe("MasterDetailDialog Escape helper", () => {
  it("always closes on Escape unless defaultPrevented", () => {
    expect(masterDetailEscapeShouldClose("Escape")).toBe(true);
    expect(masterDetailEscapeShouldClose("Enter")).toBe(false);
    expect(masterDetailEscapeShouldClose("Escape", { defaultPrevented: true })).toBe(false);
  });
});