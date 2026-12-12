/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import {
  persistLeadsWorkbenchFilterState,
  resolveLeadsWorkbenchMountState,
} from "@/lib/leads/workbench-session";
import { writeLeadsWorkbenchUserUrl } from "@/lib/leads/query";

function DateChipProbe() {
  const pathname = "/leads";
  const [remountKey, setRemountKey] = useState(0);
  const [datePreset, setDatePreset] = useState(
    () => resolveLeadsWorkbenchMountState(pathname).datePreset
  );

  return (
  <div>
      <InnerProbe
        key={remountKey}
        datePreset={datePreset}
        onPickToday={() => {
          writeLeadsWorkbenchUserUrl(
            pathname,
            {
              intakeKind: "REQUIREMENT",
              q: "",
              stage: "",
              priority: "",
              channel: "",
              assignee: "",
              category: "",
              datePreset: "today",
              dateFrom: "",
              dateTo: "",
              slaStatus: "",
              page: 0,
              leadId: null,
              sort: "created",
              dir: "desc",
            },
            undefined
          );
          persistLeadsWorkbenchFilterState(
            pathname,
            resolveLeadsWorkbenchMountState(pathname)
          );
          setDatePreset("today");
          setRemountKey((k) => k + 1);
        }}
      />
      <span data-testid="preset">{datePreset}</span>
    </div>
  );
}

function InnerProbe({
  datePreset,
  onPickToday,
}: {
  datePreset: string;
  onPickToday: () => void;
}) {
  const remountRead = resolveLeadsWorkbenchMountState("/leads").datePreset;
  return (
    <div>
      <button type="button" onClick={onPickToday}>
        Today
      </button>
      <span data-testid="remount-preset">{remountRead}</span>
      <span data-testid="parent-preset">{datePreset}</span>
    </div>
  );
}

afterEach(() => {
  cleanup();
  window.history.replaceState(window.history.state, "", "/leads");
});

describe("Leads workbench remount after Today chip", () => {
  it("keeps today in address bar and remount reads it", async () => {
    const user = userEvent.setup();
    render(<DateChipProbe />);
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(window.location.search).toMatch(/datePreset=today/);
    expect(screen.getByTestId("preset").textContent).toBe("today");
    expect(screen.getByTestId("remount-preset").textContent).toBe("today");
  });
});