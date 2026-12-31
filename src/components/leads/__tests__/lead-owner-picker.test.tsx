/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LeadOwnerPicker } from "@/components/leads/lead-owner-picker";

const users = [
  { id: "u1", name: "Riya Shah", email: "riya@example.com" },
  { id: "u2", name: "Asha Mehta", email: "asha@example.com" },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("LeadOwnerPicker", () => {
  it("opens a portaled menu and assigns an owner", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <div style={{ overflow: "auto", height: 64 }}>
        <LeadOwnerPicker
          value=""
          users={users}
          onChange={onChange}
          ariaLabel="Owner for L-1"
          variant="compact"
        />
      </div>
    );

    await user.click(screen.getByRole("button", { name: "Owner for L-1" }));

    const listbox = screen.getByRole("listbox");
    expect(listbox.parentElement).toBe(document.body);

    await user.click(screen.getByRole("option", { name: /Riya Shah/i }));
    expect(onChange).toHaveBeenCalledWith("u1");
  });

  it("can unassign from the owner menu", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <LeadOwnerPicker
        value="u1"
        users={users}
        current={users[0]}
        onChange={onChange}
        ariaLabel="Owner"
      />
    );

    await user.click(screen.getByRole("button", { name: "Owner" }));
    await user.click(screen.getByRole("option", { name: /Unassigned/i }));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});
