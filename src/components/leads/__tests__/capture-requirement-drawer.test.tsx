/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CaptureRequirementDrawer } from "@/components/leads/capture-requirement-drawer";

vi.mock("@/components/client-company-field", () => ({
  ClientCompanyField: ({
    value,
    onChange,
    placeholder,
  }: {
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
  }) => (
    <input
      aria-label="Company"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
  contactFieldsFromClient: () => ({}),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function DrawerHarness() {
  const [open, setOpen] = useState(true);
  return (
  <>
      <CaptureRequirementDrawer open={open} onClose={() => setOpen(false)} />
      <button type="button" onClick={() => setOpen(true)}>
        Reopen
      </button>
      {!open ? <p data-testid="drawer-closed">closed</p> : null}
    </>
  );
}

describe("CaptureRequirementDrawer", () => {
  it("keeps product and quantity in draft after close and removes overlay promptly", async () => {
    const user = userEvent.setup();
    render(<DrawerHarness />);

    await user.type(screen.getByLabelText("Company"), "Acme CCTV");
    await user.type(
      screen.getByPlaceholderText("Who you are speaking with"),
      "Ravi"
    );
    await user.type(
      screen.getByPlaceholderText("Specs, brand, grade, size, delivery…"),
      "8CH HD DVR x 1"
    );
    await user.type(screen.getByPlaceholderText("e.g. 500 pcs"), "1");

    await user.click(screen.getByLabelText("Close"));
    await waitFor(() => {
      expect(screen.getByTestId("drawer-closed")).toBeTruthy();
    });
    expect(screen.queryByLabelText("Close capture drawer")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Reopen" }));
    expect(
      (screen.getByPlaceholderText("Specs, brand, grade, size, delivery…") as HTMLTextAreaElement)
        .value
    ).toBe("8CH HD DVR x 1");
    expect((screen.getByPlaceholderText("e.g. 500 pcs") as HTMLInputElement).value).toBe(
      "1"
    );
    expect((screen.getByLabelText("Company") as HTMLInputElement).value).toBe("Acme CCTV");
  });
});