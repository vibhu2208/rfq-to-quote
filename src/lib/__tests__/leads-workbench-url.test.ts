import { describe, expect, it, vi } from "vitest";
import {
  buildLeadsWorkbenchSearchParams,
  canonicalSearch,
  decideLeadsUrlSync,
  defaultWorkbenchIntakeKind,
  parseLeadsWorkbenchSearchParams,
  pushLeadsWorkbenchHistory,
} from "@/lib/leads/query";

describe("leads workbench URL state", () => {
  it("defaults intake to all, or REQUIREMENT on pipeline presets", () => {
    expect(defaultWorkbenchIntakeKind()).toBe("all");
    expect(defaultWorkbenchIntakeKind({ mine: "1" })).toBe("REQUIREMENT");
    expect(defaultWorkbenchIntakeKind({ hotOnly: "1" })).toBe("REQUIREMENT");
  });

  it("round-trips Needs review + drawer lead through search params", () => {
    const params = buildLeadsWorkbenchSearchParams({
      intakeKind: "review",
      q: "cameras",
      stage: "",
      priority: "HOT",
      channel: "",
      assignee: "",
      category: "",
      datePreset: "all",
      dateFrom: "",
      dateTo: "",
      slaStatus: "",
      page: 2,
      leadId: "lead_123",
    });

    expect(params.get("intakeKind")).toBe("review");
    expect(params.get("q")).toBe("cameras");
    expect(params.get("priority")).toBe("HOT");
    expect(params.get("page")).toBe("2");
    expect(params.get("leadId")).toBe("lead_123");

    const parsed = parseLeadsWorkbenchSearchParams(params);
    expect(parsed).toMatchObject({
      intakeKind: "review",
      q: "cameras",
      priority: "HOT",
      page: 2,
      leadId: "lead_123",
    });
  });

  it("omits default intakeKind from the URL", () => {
    const params = buildLeadsWorkbenchSearchParams({
      intakeKind: "all",
      q: "",
      stage: "",
      priority: "",
      channel: "",
      assignee: "",
      category: "",
      datePreset: "all",
      dateFrom: "",
      dateTo: "",
      slaStatus: "",
      page: 0,
      leadId: null,
    });
    expect(params.toString()).toBe("");
  });

  it("keeps the open-RFQ drill-down in the URL", () => {
    const params = buildLeadsWorkbenchSearchParams({
      intakeKind: "all",
      q: "",
      stage: "",
      priority: "",
      channel: "",
      assignee: "",
      category: "",
      datePreset: "all",
      dateFrom: "",
      dateTo: "",
      slaStatus: "",
      page: 0,
      leadId: null,
      openRfq: true,
    });
    expect(params.get("openRfq")).toBe("1");
    expect(parseLeadsWorkbenchSearchParams(params).openRfq).toBe(true);
  });
});

describe("shallow date chip URL updates", () => {
  it("treats address-bar query as in sync after replaceState without pending router nav", () => {
    const desired = canonicalSearch("datePreset=today");
    const decision = decideLeadsUrlSync({
      currentSearch: desired,
      desiredSearch: desired,
      lastWrittenSearch: "",
      pendingSearch: null,
    });
    expect(decision.type).toBe("idle");
  });
});

describe("decideLeadsUrlSync", () => {
  it("writes the full query instead of adopting a stale shorter URL", () => {
    const decision = decideLeadsUrlSync({
      currentSearch: "q=L-2026-0001",
      desiredSearch: "q=L-2026-00018",
      lastWrittenSearch: "q=L-2026-00018",
      pendingSearch: "q=L-2026-00018",
    });
    expect(decision.type).toBe("write");
  });

  it("treats a URL change that the state did not make as back/forward", () => {
    const decision = decideLeadsUrlSync({
      currentSearch: "q=cameras",
      desiredSearch: "q=L-2026-00018",
      lastWrittenSearch: "q=L-2026-00018",
      pendingSearch: null,
      externalNavigation: true,
    });
    expect(decision.type).toBe("apply-external");
  });

  it("re-writes when state moved ahead of the address bar during first load", () => {
    const decision = decideLeadsUrlSync({
      currentSearch: "",
      desiredSearch: "datePreset=today",
      lastWrittenSearch: "datePreset=today",
      pendingSearch: null,
      externalNavigation: false,
    });
    expect(decision.type).toBe("write");
  });

  it("idles once the address bar matches the desired query", () => {
    const decision = decideLeadsUrlSync({
      currentSearch: "q=L-2026-00018",
      desiredSearch: "q=L-2026-00018",
      lastWrittenSearch: "q=L-2026-0001",
      pendingSearch: "q=L-2026-00018",
    });
    expect(decision.type).toBe("idle");
  });

  it("idles while a push is catching up instead of stacking duplicate writes", () => {
    const decision = decideLeadsUrlSync({
      currentSearch: "",
      desiredSearch: "",
      lastWrittenSearch: "datePreset=last7",
      pendingSearch: "",
    });
    expect(decision.type).toBe("idle");
  });

  it("writes the next preset when the bar caught up but state moved ahead", () => {
    const decision = decideLeadsUrlSync({
      currentSearch: "datePreset=last7",
      desiredSearch: "datePreset=today",
      lastWrittenSearch: "datePreset=last7",
      pendingSearch: "datePreset=last7",
    });
    expect(decision.type).toBe("write");
  });
});

describe("Today → 7 days → All time history sync", () => {
  function syncBarAndState(
    bar: string,
    state: string,
    lastWritten: string,
    pending: string | null
  ) {
    return decideLeadsUrlSync({
      currentSearch: bar,
      desiredSearch: state,
      lastWrittenSearch: lastWritten,
      pendingSearch: pending,
    });
  }

  it("does not stack duplicate All-time entries when the bar is already empty", () => {
    const afterAll = syncBarAndState("", "", "", "");
    expect(afterAll.type).toBe("idle");

    const wouldDuplicate = decideLeadsUrlSync({
      currentSearch: "",
      desiredSearch: "",
      lastWrittenSearch: "",
      pendingSearch: "",
    });
    expect(wouldDuplicate.type).toBe("idle");
  });

  it("Back to 7 days idles once popstate, state, and bar agree", () => {
    const backTo7 = decideLeadsUrlSync({
      currentSearch: "datePreset=last7",
      desiredSearch: "datePreset=last7",
      lastWrittenSearch: "",
      pendingSearch: null,
    });
    expect(backTo7.type).toBe("idle");
  });
});

describe("pushLeadsWorkbenchHistory", () => {
  it("skips push when the address bar already matches", () => {
    const pushState = vi.fn();
    vi.stubGlobal("window", {
      location: { search: "?datePreset=today" },
      history: { pushState, replaceState: vi.fn(), state: null },
    });
    pushLeadsWorkbenchHistory("/leads", "datePreset=today");
    expect(pushState).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
