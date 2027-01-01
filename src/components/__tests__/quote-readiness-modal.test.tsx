/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QuoteReadinessModal } from "@/components/quote-readiness-modal";
import { collectReadinessGaps } from "@/lib/quote-readiness";

describe("QuoteReadinessModal", () => {
  it("closes on Escape and backdrop click", () => {
    cleanup();
    const onClose = vi.fn();
    render(
      <QuoteReadinessModal
        open
        onClose={onClose}
        readyToSend={false}
        readinessGaps={[]}
        readinessWaived={false}
        onWaivedChange={() => {}}
        onFixGap={() => {}}
      />
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockClear();
    const backdrop = dialog.parentElement;
    expect(backdrop).toBeTruthy();
    fireEvent.mouseDown(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows Required badges on non-waivable gaps", () => {
    cleanup();
    const gaps = collectReadinessGaps({
      buyerCompany: "",
      validity: "-5 days",
      lines: [{ name: "Switch", unitPrice: 0, hsnCode: "8517" }],
    });
    render(
      <QuoteReadinessModal
        open
        onClose={() => {}}
        readyToSend={false}
        readinessGaps={gaps}
        readinessWaived={false}
        onWaivedChange={() => {}}
        onFixGap={() => {}}
      />
    );
    const badges = screen.getAllByTestId("readiness-gap-required-badge");
    expect(badges.length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByTestId("readiness-gap-validity-invalid")
    ).toBeTruthy();
  });

  it("offers Download anyway in one click when only optional gaps remain", () => {
    cleanup();
    const gaps = collectReadinessGaps({
      buyerCompany: "Cafe",
      buyerAddress: "1 Road",
      buyerState: "Maharashtra",
      lines: [{ name: "Switch", unitPrice: 100, hsnCode: "" }],
    });
    const onContinue = vi.fn();
    const onClose = vi.fn();
    const onWaivedChange = vi.fn();
    render(
      <QuoteReadinessModal
        open
        onClose={onClose}
        readyToSend={false}
        readinessGaps={gaps}
        readinessWaived={false}
        onWaivedChange={onWaivedChange}
        onFixGap={() => {}}
        continueAction={{
          label: "Download anyway",
          onContinue,
        }}
      />
    );
    fireEvent.click(screen.getByTestId("quote-readiness-download-anyway"));
    expect(onWaivedChange).toHaveBeenCalledWith(true);
    expect(onClose).toHaveBeenCalled();
    expect(onContinue).toHaveBeenCalled();
  });

  it("offers Continue & Download PDF after waiving optional gaps", () => {
    cleanup();
    const gaps = collectReadinessGaps({
      buyerCompany: "Cafe",
      buyerAddress: "1 Road",
      buyerState: "Maharashtra",
      validity: "-5 days",
      lines: [{ name: "Switch", unitPrice: 100, hsnCode: "" }],
    });
    const onContinue = vi.fn();
    const onClose = vi.fn();
    render(
      <QuoteReadinessModal
        open
        onClose={onClose}
        readyToSend={false}
        readinessGaps={gaps}
        readinessWaived={false}
        onWaivedChange={() => {}}
        onFixGap={() => {}}
        continueAction={{
          label: "Continue & Download PDF",
          onContinue,
        }}
      />
    );
    expect(screen.queryByTestId("quote-readiness-continue-export")).toBeNull();
    cleanup();
    render(
      <QuoteReadinessModal
        open
        onClose={onClose}
        readyToSend={false}
        readinessGaps={gaps}
        readinessWaived
        onWaivedChange={() => {}}
        onFixGap={() => {}}
        continueAction={{
          label: "Continue & Download PDF",
          onContinue,
        }}
      />
    );
    fireEvent.click(screen.getByTestId("quote-readiness-continue-export"));
    expect(onClose).toHaveBeenCalled();
    expect(onContinue).toHaveBeenCalled();
  });
});