/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ClientContactsEditor } from "@/components/client-contacts-editor";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function DialogShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  if (!open) return <p data-testid="closed">closed</p>;
  return (
    <div
      role="dialog"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      {children}
    </div>
  );
}

describe("ClientContactsEditor Escape", () => {
  it("contact name input uses autoComplete off", async () => {
    const user = userEvent.setup();
    render(
      <ClientContactsEditor partyId="p1" contacts={[]} onChange={() => {}} />
    );
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    const name = screen.getByPlaceholderText("Contact name");
    expect(name.getAttribute("autocomplete")).toBe("off");
  });

  it("first Escape with dirty draft reverts without closing; second Escape closes dialog", async () => {
    const user = userEvent.setup();
    render(
      <DialogShell>
        <ClientContactsEditor partyId="p1" contacts={[]} onChange={() => {}} />
      </DialogShell>
    );

    await user.click(screen.getByRole("button", { name: "Add contact" }));
    const name = screen.getByPlaceholderText("Contact name");
    await user.click(name);
    await user.type(name, "Jane");
    await user.keyboard("{Escape}");
    expect((name as HTMLInputElement).value).toBe("");
    expect(screen.getByRole("dialog")).toBeTruthy();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});