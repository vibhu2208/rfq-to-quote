import { describe, expect, it } from "vitest";
import { leadsWorkbenchDesiredSearchString } from "@/lib/use-leads-workbench-url-commit";

const emptyWorkbench = {
  intakeKind: "all" as const,
  q: "",
  debouncedQ: "",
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
  openRfq: false,
  sort: "created",
  dir: "desc" as const,
};

describe("leadsWorkbenchDesiredSearchString", () => {
  it("returns stage param while list data is still loading (pageClampReady false)", () => {
    const desired = leadsWorkbenchDesiredSearchString({
      addressBarSearch: "",
      state: { ...emptyWorkbench, stage: "NEGOTIATION" },
      total: 0,
      pageClampReady: false,
    });
    expect(desired).toBe("stage=NEGOTIATION");
  });

  it("returns search q without waiting for counts", () => {
    const desired = leadsWorkbenchDesiredSearchString({
      addressBarSearch: "",
      state: { ...emptyWorkbench, debouncedQ: "acme", q: "acme" },
      total: 0,
      pageClampReady: false,
    });
    expect(desired).toBe("q=acme");
  });

  it("returns null when the address bar already matches committed filters", () => {
    const desired = leadsWorkbenchDesiredSearchString({
      addressBarSearch: "priority=HOT",
      state: { ...emptyWorkbench, priority: "HOT" },
      total: 50,
      pageClampReady: true,
    });
    expect(desired).toBeNull();
  });

  it("includes priority when it diverges from the URL", () => {
    const desired = leadsWorkbenchDesiredSearchString({
      addressBarSearch: "",
      state: { ...emptyWorkbench, priority: "HOT" },
      total: 0,
      pageClampReady: false,
    });
    expect(desired).toBe("priority=HOT");
  });
});