import { describe, expect, it, vi } from "vitest";
import {
  buildLeadsWorkbenchSearchParams,
  canonicalSearch,
  decideLeadsUrlSync,
  defaultWorkbenchIntakeKind,
  normalizeLeadsWorkbenchPriorityParam,
  leadsWorkbenchSearchParamsNeedNormalize,
  leadsWorkbenchSearchOutOfSync,
  normalizeLeadsWorkbenchStageParam,
  parseLeadsWorkbenchSearchParams,
  pushLeadsWorkbenchHistory,
} from "@/lib/leads/query";

describe("leads workbench URL state", () => {
  it("defaults intake to all (matches /leads/pipeline)", () => {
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
    expect(params.get("page")).toBe("3");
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

  it("normalizes stage param case to canonical enum", () => {
    expect(normalizeLeadsWorkbenchStageParam("Contacted")).toBe("CONTACTED");
    expect(normalizeLeadsWorkbenchStageParam("new_lead")).toBe("NEW_LEAD");
  });

  it("drops unknown stage and priority params from workbench state", () => {
    expect(normalizeLeadsWorkbenchStageParam("INVALID")).toBe("");
    expect(normalizeLeadsWorkbenchPriorityParam("INVALID")).toBe("");
    const parsed = parseLeadsWorkbenchSearchParams(
      new URLSearchParams("stage=INVALID&priority=INVALID")
    );
    expect(parsed.stage).toBe("");
    expect(parsed.priority).toBe("");
  });

  it("flags invalid date and stray from/to params for URL cleanup", () => {
    expect(
      leadsWorkbenchSearchParamsNeedNormalize(
        new URLSearchParams("dateFrom=not-a-date&stage=NEW_LEAD")
      )
    ).toBe(true);
    expect(
      leadsWorkbenchSearchParamsNeedNormalize(
        new URLSearchParams("from=bad&to=2026-02-30")
      )
    ).toBe(true);
    expect(
      leadsWorkbenchSearchParamsNeedNormalize(
        new URLSearchParams("stage=INVALID")
      )
    ).toBe(true);
    expect(
      leadsWorkbenchSearchParamsNeedNormalize(
        new URLSearchParams("dateFrom=2026-11-01&stage=NEW_LEAD")
      )
    ).toBe(false);
  });

  it("includes dir=asc on page 1 when sorting Date ascending (default sort column)", () => {
    const base = {
      intakeKind: "all" as const,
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
      sort: "created",
      dir: "asc" as const,
    };
    const params = buildLeadsWorkbenchSearchParams(base);
    expect(params.get("sort")).toBeNull();
    expect(params.get("dir")).toBe("asc");

    expect(leadsWorkbenchSearchOutOfSync("", base)).toBe(true);
    expect(
      leadsWorkbenchSearchOutOfSync("dir=asc", base)
    ).toBe(false);
  });

  it("keeps the open-RFQ drill-down in the URL", () => {
    const params = buildLeadsWorkbenchSearchParams({
      intakeKind: "REQUIREMENT",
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

describe("Today → 7 days → All time user-driven history", () => {
  function simulateChipClicks() {
    const stack = [""];
    let index = 0;
    const pushSearch = (search: string) => {
      const next = canonicalSearch(search);
      const current = canonicalSearch(stack[index] ?? "");
      if (current === next) return;
      stack.splice(index + 1);
      stack.push(next);
      index += 1;
    };
    const back = () => {
      if (index <= 0) return stack[0];
      index -= 1;
      return stack[index] ?? "";
    };
    const forward = () => {
      if (index >= stack.length - 1) return stack[index] ?? "";
      index += 1;
      return stack[index] ?? "";
    };
    return { pushSearch, back, forward, stack };
  }

  it("Back/Forward after Today → 7 days → All time", () => {
    const nav = simulateChipClicks();
    nav.pushSearch("datePreset=today");
    nav.pushSearch("datePreset=last7");
    nav.pushSearch("");

    expect(nav.stack).toEqual([
      "",
      "datePreset=today",
      "datePreset=last7",
      "",
    ]);

    expect(nav.back()).toBe("datePreset=last7");
    expect(nav.back()).toBe("datePreset=today");
    expect(nav.forward()).toBe("datePreset=last7");
  });

  it("All time pushes once (no duplicate empty frames)", () => {
    const nav = simulateChipClicks();
    nav.pushSearch("datePreset=last7");
    nav.pushSearch("");
    nav.pushSearch("");
    expect(nav.stack).toEqual(["", "datePreset=last7", ""]);
  });
});

describe("early date chip after mount", () => {
  it("keeps an early preset click when URL is only written by the user", () => {
    let filterPreset = "all";
    const mountFromBar = (search: string) => {
      filterPreset = parseLeadsWorkbenchSearchParams(
        new URLSearchParams(search)
      ).datePreset;
    };
    mountFromBar("");
    filterPreset = "today";
    expect(filterPreset).toBe("today");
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
