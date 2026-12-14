import { describe, expect, it } from "vitest";
import {
  DASHBOARD_HOT_HIGH_KPI_LABEL,
  DASHBOARD_HOT_HIGH_KPI_TITLE,
  HOT_LEADS_WORKBENCH_SUBTITLE,
  HOT_LEADS_WORKBENCH_TITLE,
} from "@/lib/leads/hot-leads-copy";

describe("hot & high leads copy", () => {
  it("states that /leads/hot includes High priority, not Hot-only filter", () => {
    expect(HOT_LEADS_WORKBENCH_TITLE).toMatch(/high/i);
    expect(HOT_LEADS_WORKBENCH_SUBTITLE).toMatch(/hot/i);
    expect(HOT_LEADS_WORKBENCH_SUBTITLE.toLowerCase()).toContain("filter");
    expect(DASHBOARD_HOT_HIGH_KPI_LABEL).toMatch(/high/i);
    expect(DASHBOARD_HOT_HIGH_KPI_TITLE).toMatch(/\/leads\/hot/i);
  });
});