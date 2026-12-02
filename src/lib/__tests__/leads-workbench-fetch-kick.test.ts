import { describe, expect, it, vi } from "vitest";
import {
  kickLeadsWorkbenchListFetches,
  leadsKeys,
  listFiltersFromWorkbenchState,
  serializeLeadsListFilters,
} from "@/lib/leads/query";

describe("kickLeadsWorkbenchListFetches", () => {
  it("fetches list and counts with staleTime 0", () => {
    const fetchQuery = vi.fn().mockResolvedValue({});
    const filters = listFiltersFromWorkbenchState({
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
      sort: "created",
      dir: "desc",
    });
    kickLeadsWorkbenchListFetches({ fetchQuery }, filters);
    expect(fetchQuery).toHaveBeenCalledTimes(2);
    const listKey = leadsKeys.list(filters);
    expect(fetchQuery.mock.calls[0][0].queryKey).toEqual(listKey);
    expect(fetchQuery.mock.calls[0][0].staleTime).toBe(0);
    expect(fetchQuery.mock.calls[1][0].queryKey).toEqual([
      ...listKey,
      "stage-counts",
    ]);
  });

  it("builds distinct filters for all vs today presets", () => {
    const all = listFiltersFromWorkbenchState({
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
      sort: "created",
      dir: "desc",
    });
    const today = listFiltersFromWorkbenchState({
      intakeKind: "all",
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
    });
    expect(leadsKeys.list(all)).not.toEqual(leadsKeys.list(today));
    expect(serializeLeadsListFilters(all)).toContain('"datePreset":"all"');
    expect(serializeLeadsListFilters(today)).toContain('"datePreset":"today"');
  });
});