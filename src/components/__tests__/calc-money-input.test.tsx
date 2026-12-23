/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalcMoneyInput } from "@/components/calc-money-input";
import { QUOTE_LINE_ZERO_PRICE_WARNING } from "@/lib/quote-line-field-validation";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("CalcMoneyInput", () => {
  it("reverts a negative sell price on blur without leaving the field marked invalid", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<CalcMoneyInput value={1200} onCommit={onCommit} />);
    const input = screen.getByRole("textbox");
    await user.click(input);
    await user.keyboard("{Control>}a{/Control}-100");
    await user.tab();
    expect(onCommit).not.toHaveBeenCalled();
    expect((input as HTMLInputElement).value).toBe("1200");
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByText("Price cannot be negative")).toBeNull();
  });

  it("commits zero and shows the zero-price warning", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState(1200);
      return (
        <CalcMoneyInput
          value={value}
          onCommit={setValue}
          zeroPriceWarning={QUOTE_LINE_ZERO_PRICE_WARNING}
        />
      );
    }
    render(<Harness />);
    const input = screen.getByRole("textbox");
    await user.click(input);
    await user.keyboard("{Control>}a{/Control}0");
    await user.tab();
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("0");
    expect(screen.getByText(QUOTE_LINE_ZERO_PRICE_WARNING)).toBeTruthy();
  });
});