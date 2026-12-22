/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CallStatusDropdown } from "@/components/telemarketing/call-status-dropdown";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("CallStatusDropdown", () => {
  it("renders the open menu on document.body so table rows cannot cover it", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <div style={{ overflow: "auto", height: 80 }}>
        <CallStatusDropdown status="NO_ACTION" onChange={onChange} contactLabel="Ravi" />
      </div>
    );

    await user.click(
      screen.getByRole("button", { name: /Call status for Ravi/i })
    );

    const listbox = screen.getByRole("listbox");
    expect(listbox.parentElement).toBe(document.body);
    expect(screen.getByRole("option", { name: "Call Back Requested" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Couldn't Connect" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Move to Lead" })).toBeTruthy();
  });

  it("selects a status from the portaled menu", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <CallStatusDropdown status="NO_ACTION" onChange={onChange} contactLabel="Ravi" />
    );

    await user.click(
      screen.getByRole("button", { name: /Call status for Ravi/i })
    );
    await user.click(screen.getByRole("option", { name: "Connected" }));

    expect(onChange).toHaveBeenCalledWith("CONNECTED");
  });
});
