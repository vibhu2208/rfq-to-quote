/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InlineEditableCell } from "@/components/telemarketing/inline-editable-cell";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("InlineEditableCell", () => {
  it("restores the original value on Escape and does not call onSave when blur follows", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <InlineEditableCell value="5551234567" fieldLabel="Phone" onSave={onSave} />
    );

    await user.dblClick(screen.getByText("5551234567"));
    const input = screen.getByRole("textbox");
    await user.clear(input);
    await user.type(input, "9998887777");
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("5551234567")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("clears validation errors and restores value after Enter then Escape", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockImplementation(async (next: string) => {
      if (next.includes("ab")) {
        throw new Error("Phone must contain only digits");
      }
    });

    render(
      <InlineEditableCell value="5551234567" fieldLabel="Phone" onSave={onSave} />
    );

    await user.dblClick(screen.getByText("5551234567"));
    const input = screen.getByRole("textbox");
    await user.clear(input);
    await user.type(input, "12ab");
    await user.keyboard("{Enter}");

    expect(screen.getByText("Phone must contain only digits")).toBeTruthy();
    expect(screen.getByRole("textbox")).toBeTruthy();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("Phone must contain only digits")).toBeNull();
    expect(screen.getByText("5551234567")).toBeTruthy();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith("12ab");
  });

  it("rejects whitespace-only names and restores the previous value on server failure", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockRejectedValue(new Error("Contact name cannot be empty"));

    render(
      <InlineEditableCell
        value="Ravi Kumar"
        fieldLabel="Name"
        requireNonEmptyTrim
        onSave={onSave}
      />
    );

    await user.dblClick(screen.getByText("Ravi Kumar"));
    const input = screen.getByRole("textbox");
    await user.clear(input);
    await user.type(input, "   ");
    await user.tab();

    expect(screen.getByText("Contact name cannot be empty")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, "Bad Name");
    await user.tab();

    expect(screen.getByText("Contact name cannot be empty")).toBeTruthy();
    expect((input as HTMLInputElement).value).toBe("Ravi Kumar");
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("shows a dash for empty values with an accessible add action when emptyDisplay is dash", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <InlineEditableCell
        value=""
        emptyActionLabel="Add email"
        emptyDisplay="dash"
        fieldLabel="Email"
        onSave={onSave}
      />
    );

    const trigger = screen.getByRole("button", { name: "Add email" });
    expect(trigger.textContent).toContain("—");

    await user.click(trigger);
    expect(screen.getByRole("textbox")).toBeTruthy();
  });
});