/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { LineQtyInput } from "@/components/quote-builder";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("LineQtyInput", () => {
  it("commits a valid quantity on Enter without a separate blur click", () => {
    const onCommit = vi.fn();
    function Harness() {
      const [qty, setQty] = useState(2);
      return (
        <div>
          <LineQtyInput
            value={qty}
            unit="NOS"
            ariaLabel="Quantity"
            fieldId="qty-0"
            onCommit={(next) => {
              setQty(next);
              onCommit(next);
            }}
          />
          <span data-testid="committed-qty">{qty}</span>
        </div>
      );
    }
    render(<Harness />);
    const input = screen.getByLabelText("Quantity") as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "5" } });
    expect(input.value).toBe("5");
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(5);
    expect(screen.getByTestId("committed-qty").textContent).toBe("5");
    expect(input.value).toBe("5");
  });

  it("reverts invalid quantity on Enter without leaving the field marked invalid", () => {
    const onCommit = vi.fn();
    render(
      <LineQtyInput
        value={2}
        unit="NOS"
        ariaLabel="Quantity"
        fieldId="qty-0"
        onCommit={onCommit}
      />
    );
    const input = screen.getByLabelText("Quantity") as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    expect(onCommit).not.toHaveBeenCalled();
    expect(input.value).toBe("2");
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByText("Quantity must be greater than 0")).toBeNull();
  });
});