/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import {
  quoteLineDiscountDraftError,
  quoteLineInlineErrorAfterCommit,
  resolveQuoteLineDiscountInput,
  sanitizeQuoteLineDiscountDraft,
} from "@/lib/quote-line-field-validation";

function DiscountHarness({
  initial = 75,
  onCommit = vi.fn(),
}: {
  initial?: number;
  onCommit?: (value: number) => void;
}) {
  const [value, setValue] = useState(initial);
  const [text, setText] = useState(initial > 0 ? String(initial) : "");
  const [inlineError, setInlineError] = useState("");

  return (
    <div>
      <input
        data-line-field="disc-0"
        aria-label="Discount"
        aria-invalid={inlineError ? true : undefined}
        value={text}
        onChange={(e) => {
          const raw = e.target.value;
          const nextDraft = sanitizeQuoteLineDiscountDraft(raw);
          if (nextDraft === null) return;
          const draftError = quoteLineDiscountDraftError(nextDraft);
          setInlineError(draftError ?? "");
          setText(nextDraft);
        }}
        onBlur={() => {
          const result = resolveQuoteLineDiscountInput(text, value);
          if (!result.ok) {
            setText(value > 0 ? String(value) : "");
            setInlineError(quoteLineInlineErrorAfterCommit(result));
            return;
          }
          setInlineError("");
          if (result.value !== value) {
            setValue(result.value);
            onCommit(result.value);
          }
        }}
      />
      {inlineError ? <p>{inlineError}</p> : null}
    </div>
  );
}

describe("line discount typing", () => {
  it("shows a negative error while typing -5", () => {
    render(<DiscountHarness onCommit={vi.fn()} />);
    const input = screen.getByLabelText("Discount") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "-5" } });
    expect(screen.getByText("Discount cannot be negative")).toBeTruthy();
    cleanup();
  });

  it("reverts -5 on blur without leaving the field marked invalid", () => {
    const onCommit = vi.fn();
    render(<DiscountHarness onCommit={onCommit} />);
    const input = screen.getByLabelText("Discount") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "-5" } });
    expect(input.value).toBe("-5");
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByText("Discount cannot be negative")).toBeNull();
    cleanup();
  });
});