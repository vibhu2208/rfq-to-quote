/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  InvoiceCancelModal,
  invoiceCancelConfirmEnabled,
} from "@/components/invoice-cancel-modal";

describe("invoice cancel modal helpers", () => {
  it("requires a non-empty trimmed reason", () => {
    expect(invoiceCancelConfirmEnabled("")).toBe(false);
    expect(invoiceCancelConfirmEnabled("   ")).toBe(false);
    expect(invoiceCancelConfirmEnabled(" duplicate issued ")).toBe(true);
  });
});

describe("InvoiceCancelModal", () => {
  it("dismisses on Escape and backdrop without confirming", () => {
    cleanup();
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <InvoiceCancelModal
        open
        invoiceNumber="INV0042"
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Cancel invoice INV0042/)).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    onClose.mockClear();
    const backdrop = screen.getByRole("dialog").parentElement;
    fireEvent.mouseDown(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("submits only when the user confirms with a reason", () => {
    cleanup();
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <InvoiceCancelModal
        open
        invoiceNumber="INV0099"
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/Why is this invoice/), {
      target: { value: "Created in error" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel invoice" }));
    expect(onConfirm).toHaveBeenCalledWith("Created in error");
    expect(onClose).not.toHaveBeenCalled();
  });
});