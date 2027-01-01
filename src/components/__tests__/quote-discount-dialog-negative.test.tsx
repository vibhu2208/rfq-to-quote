/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { QuoteDiscountDialog } from "@/components/quote-discount-dialog";

const LINES = [{ qty: 1, unitPrice: 1000, discountPercent: 0 }];

function DiscountDialogHarness({
  amountMode = false,
}: {
  amountMode?: boolean;
}) {
  const [percent, setPercent] = useState(0);
  const [amount, setAmount] = useState(0);
  const [methods, setMethods] = useState<{ method: "header" | "lines" }>({
    method: "header",
  });
  const [mode, setMode] = useState(amountMode);

  return (
    <QuoteDiscountDialog
      percent={percent}
      amount={amount}
      amountMode={mode}
      lines={LINES}
      methods={methods}
      onPercentChange={setPercent}
      onAmountChange={setAmount}
      onAmountModeChange={setMode}
      onMethodsChange={setMethods}
      onCancel={vi.fn()}
      onApply={vi.fn()}
    />
  );
}

describe("QuoteDiscountDialog negative input (KAN-273)", () => {
  it("keeps -10 in percent field, shows error, and disables Apply", () => {
    render(<DiscountDialogHarness />);
    const input = screen.getByRole("textbox", { name: /discount %/i }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "-10" } });
    expect(input.value).toBe("-10");
    expect(screen.getByRole("alert").textContent).toMatch(/cannot be negative/i);
    const apply = screen.getByRole("button", { name: /apply discount/i });
    expect((apply as HTMLButtonElement).disabled).toBe(true);
    cleanup();
  });

  it("keeps -100 in fixed amount field, shows error, and disables Apply", () => {
    render(<DiscountDialogHarness amountMode />);
    const input = screen.getByRole("textbox", {
      name: /discount amount/i,
    }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "-100" } });
    expect(input.value).toBe("-100");
    expect(screen.getByRole("alert").textContent).toMatch(/cannot be negative/i);
    const apply = screen.getByRole("button", { name: /apply discount/i });
    expect((apply as HTMLButtonElement).disabled).toBe(true);
    cleanup();
  });
});