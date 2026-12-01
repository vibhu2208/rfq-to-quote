/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
import {
  MASTER_DETAIL_BACKDROP_SELECTOR,
  MASTER_DETAIL_PANEL_MAX_REM,
  MasterDetailDialog,
  masterDetailEscapeShouldClose,
  masterDetailOverlayClickShouldClose,
  masterDetailPanelHorizontalBounds,
} from "@/components/master-detail-dialog";

describe("MasterDetailDialog overlay", () => {
  it("closes only when the backdrop element received the click", () => {
    const backdrop = {};
    const panel = {};

    expect(masterDetailOverlayClickShouldClose(backdrop, backdrop)).toBe(true);
    expect(masterDetailOverlayClickShouldClose(panel, backdrop)).toBe(false);
    expect(masterDetailOverlayClickShouldClose(null, backdrop)).toBe(false);
  });

  it("at 1280×800 the panel spans x 256–1024 (48rem cap, centered)", () => {
    expect(MASTER_DETAIL_PANEL_MAX_REM).toBe(48);
    const bounds = masterDetailPanelHorizontalBounds(1280);
    expect(bounds.width).toBe(768);
    expect(bounds.left).toBe(256);
    expect(bounds.right).toBe(1024);
  });

  it("calls onClose when the backdrop is clicked", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const onClose = vi.fn();
    act(() => {
      root.render(
        <MasterDetailDialog
          title="Client"
          kind="client"
          data={{}}
          onClose={onClose}
        />
      );
    });

    const backdrop = document.querySelector(
      MASTER_DETAIL_BACKDROP_SELECTOR
    ) as HTMLElement | null;
    expect(backdrop).toBeTruthy();
    act(() => {
      backdrop?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true })
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    root.unmount();
    host.remove();
  });

  it("calls onClose when Escape is pressed", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const onClose = vi.fn();
    act(() => {
      root.render(
        <MasterDetailDialog
          title="Client"
          kind="client"
          data={{}}
          onClose={onClose}
        />
      );
    });

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    root.unmount();
    host.remove();
  });

  it("calls onClose when Escape fires from a focused input (capture listener)", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const onClose = vi.fn();
    act(() => {
      root.render(
        <MasterDetailDialog
          title="Client"
          kind="client"
          data={{}}
          onClose={onClose}
        >
          <input data-testid="inner-input" />
        </MasterDetailDialog>
      );
    });

    const input = document.querySelector("[data-testid=inner-input]") as HTMLInputElement;
    input?.focus();
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    root.unmount();
    host.remove();
  });
});

describe("MasterDetailDialog Escape helper", () => {
  it("always closes on Escape unless defaultPrevented", () => {
    expect(masterDetailEscapeShouldClose("Escape")).toBe(true);
    expect(masterDetailEscapeShouldClose("Enter")).toBe(false);
    expect(masterDetailEscapeShouldClose("Escape", { defaultPrevented: true })).toBe(false);
  });
});