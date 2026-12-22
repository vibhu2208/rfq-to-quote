/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  TelemarketingContactDrawer,
  hasTelemarketingDrawerInnerEscapeLayer,
} from "@/components/telemarketing/telemarketing-contact-drawer";

vi.mock("@/components/app-toast", () => ({
  useToast: () => ({
    toast: Object.assign(vi.fn(), { saving: vi.fn(() => 1), settle: vi.fn() }),
  }),
}));

vi.mock("next/link", () => ({
  default: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

const CONTACT = {
  id: "c-1",
  name: "Ravi",
  company: "Acme",
  role: "IT",
  phone: "9876543210",
  email: "ravi@acme.test",
  source: "MANUAL",
  tags: ["vip"],
  callStatus: "NEW" as const,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  assignedTo: null,
  calls: [],
  reminders: [],
  timeline: [],
  alternatives: [],
  convertedLead: null,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("hasTelemarketingDrawerInnerEscapeLayer", () => {
  const base = {
    editField: null,
    tagAdding: false,
    logOpen: false,
    reminderOpen: false,
    linkFormOpen: false,
    callbackOpen: false,
    leadConfirmOpen: false,
  };

  it("is true when an inline field or nested layer is active", () => {
    expect(hasTelemarketingDrawerInnerEscapeLayer({ ...base, editField: "phone" })).toBe(true);
    expect(hasTelemarketingDrawerInnerEscapeLayer({ ...base, tagAdding: true })).toBe(true);
    expect(hasTelemarketingDrawerInnerEscapeLayer({ ...base, logOpen: true })).toBe(true);
    expect(hasTelemarketingDrawerInnerEscapeLayer(base)).toBe(false);
  });
});

describe("TelemarketingContactDrawer Escape", () => {
  it("cancels inline phone edit on Escape without closing the drawer", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ contact: CONTACT }),
      })
    );

    render(
      <TelemarketingContactDrawer contactId="c-1" users={[]} onClose={onClose} />
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeTruthy();
    });

    await user.click(screen.getByRole("button", { name: /Edit phone/i }));
    const input = screen.getByDisplayValue("9876543210");
    await user.clear(input);
    await user.type(input, "1112223333");
    await user.keyboard("{Escape}");

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Edit phone: 9876543210/i })).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("cancels tag input on Escape without closing the drawer", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ contact: CONTACT }),
      })
    );

    render(
      <TelemarketingContactDrawer contactId="c-1" users={[]} onClose={onClose} />
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeTruthy();
    });

    await user.click(screen.getByRole("button", { name: "Add" }));
    const tagInput = screen.getByPlaceholderText("Tag");
    await user.type(tagInput, "new-tag");
    await user.keyboard("{Escape}");

    expect(screen.queryByPlaceholderText("Tag")).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});