/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DateRangePicker, dateRangePickerLabel } from "@/components/date-range-picker";

afterEach(() => {
  cleanup();
});

describe("dateRangePickerLabel", () => {
  it("uses the placeholder when no dates are set", () => {
    expect(dateRangePickerLabel("", "", "Date")).toBe("Date");
    expect(dateRangePickerLabel("", "", "Updated")).toBe("Updated");
  });
});

describe("DateRangePicker", () => {
  it('displays "Updated" when placeholder="Updated" is passed', () => {
    render(
      <DateRangePicker from="" to="" onCommit={vi.fn()} placeholder="Updated" />
    );
    const trigger = screen.getByRole("button", { name: "Updated date range" });
    expect(trigger.textContent).toContain("Updated");
  });
});