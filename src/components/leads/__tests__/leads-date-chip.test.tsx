/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import {
  leadsDateFilterPending,
  leadsDateScopeKey,
} from "@/lib/leads/date-scope-pending";

function StaticPendingChip() {
  const pending = leadsDateFilterPending("last7||", "all||", "last7||");
  return <span data-testid="chip">{pending ? "…" : "last7"}</span>;
}

// Re-implement with working state for interaction test
function InteractiveDateChip() {
  const [selected, setSelected] = useState("all");
  const [dataScope, setDataScope] = useState("all||");
  const [pendingScope, setPendingScope] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);

  const selectedScope = leadsDateScopeKey(selected, "", "");
  const pending = leadsDateFilterPending(pendingScope, dataScope, selectedScope, {
    scopeLoading: fetching,
    listMatchesSelection: !fetching && pendingScope === null,
  });

  useEffect(() => {
    if (!fetching && pendingScope && pendingScope === selectedScope) {
      setDataScope(selectedScope);
      setPendingScope(null);
    }
  }, [fetching, pendingScope, selectedScope]);

  return (
    <button
      type="button"
      data-testid="chip"
      aria-busy={pending ? true : undefined}
      onClick={() => {
        const next = "last7";
        const nextScope = leadsDateScopeKey(next, "", "");
        setPendingScope(nextScope);
        setSelected(next);
        setFetching(true);
        setTimeout(() => setFetching(false), 30);
      }}
    >
      {pending ? "…" : selected}
    </button>
  );
}

afterEach(() => {
  cleanup();
});

describe("Leads date chip pending ellipsis", () => {
  it("shows static ellipsis when pendingScope disagrees with displayed data", () => {
    render(<StaticPendingChip />);
    expect(screen.getByTestId("chip").textContent).toBe("…");
  });

  it("shows ellipsis after click before data scope catches up", async () => {
    const user = userEvent.setup();
    render(<InteractiveDateChip />);
    expect(screen.getByTestId("chip").textContent).toBe("all");
    await user.click(screen.getByTestId("chip"));
    expect(screen.getByTestId("chip").textContent).toBe("…");
  });

  it("shows ellipsis immediately on click (synchronous pending state)", () => {
    render(<InteractiveDateChip />);
    expect(screen.getByTestId("chip").textContent).toBe("all");
    fireEvent.click(screen.getByTestId("chip"));
    expect(screen.getByTestId("chip").textContent).toBe("…");
  });
});