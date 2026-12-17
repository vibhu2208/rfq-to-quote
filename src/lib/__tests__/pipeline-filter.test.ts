import { describe, expect, it } from "vitest";
import {
  filterPipelineLeads,
  groupPipelineLeadsByStage,
  PIPELINE_LEADS_FETCH_URL,
  PIPELINE_PRIORITY_FILTER_OPTIONS,
  pipelineFiltersActive,
  pipelineLeadMatchesPriority,
  pipelineLeadMatchesSearch,
} from "@/lib/leads/pipeline-filter";
import { EXIT_STAGES, LEAD_PRIORITIES, PROCESS_STAGES } from "@/lib/leads/constants";

const sample = {
  leadNumber: "LD-1001",
  customerName: "Ravi Kumar",
  customerCompany: "Acme Tools",
  subject: "Need drill bits",
  rawText: "10mm carbide bits qty 50",
  assignedToName: "Priya Shah",
  priority: "HIGH",
};

describe("pipelineLeadMatchesSearch", () => {
  it("matches case-insensitively across lead fields", () => {
    expect(pipelineLeadMatchesSearch(sample, "acme")).toBe(true);
    expect(pipelineLeadMatchesSearch(sample, "LD-1001")).toBe(true);
    expect(pipelineLeadMatchesSearch(sample, "priya")).toBe(true);
    expect(pipelineLeadMatchesSearch(sample, "carbide")).toBe(true);
    expect(pipelineLeadMatchesSearch(sample, "nomatch")).toBe(false);
  });

  it("treats blank query as pass-through", () => {
    expect(pipelineLeadMatchesSearch(sample, "  ")).toBe(true);
  });
});

describe("pipelineLeadMatchesPriority", () => {
  it("filters exact priority when set", () => {
    expect(pipelineLeadMatchesPriority("HIGH", "HIGH")).toBe(true);
    expect(pipelineLeadMatchesPriority("HOT", "HIGH")).toBe(false);
    expect(pipelineLeadMatchesPriority("HOT", "HOT")).toBe(true);
    expect(pipelineLeadMatchesPriority("MEDIUM", "")).toBe(true);
  });
});

describe("PIPELINE_PRIORITY_FILTER_OPTIONS", () => {
  it("includes every lead priority including Hot", () => {
    const values = PIPELINE_PRIORITY_FILTER_OPTIONS.map((o) => o.value).filter(
      Boolean
    );
    expect(values).toEqual([...LEAD_PRIORITIES]);
    expect(
      PIPELINE_PRIORITY_FILTER_OPTIONS.some((o) => o.label === "Hot")
    ).toBe(true);
  });
});

describe("filterPipelineLeads", () => {
  const rows = [
    sample,
    { ...sample, leadNumber: "LD-2", priority: "LOW", customerCompany: "Beta" },
  ];

  it("combines query and priority filters", () => {
    const filtered = filterPipelineLeads(rows, {
      query: "beta",
      priority: "LOW",
    });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.leadNumber).toBe("LD-2");
  });
});

describe("pipelineFiltersActive", () => {
  it("is true when search or priority is set", () => {
    expect(pipelineFiltersActive({ query: "", priority: "" })).toBe(false);
    expect(pipelineFiltersActive({ query: "x", priority: "" })).toBe(true);
    expect(pipelineFiltersActive({ query: "", priority: "HIGH" })).toBe(true);
  });
});

describe("PIPELINE_LEADS_FETCH_URL", () => {
  it("does not restrict intakeKind so JUNK and SKIPPED leads are included", () => {
    const url = new URL(PIPELINE_LEADS_FETCH_URL, "http://localhost");
    expect(url.searchParams.get("intakeKind")).toBeNull();
    expect(url.searchParams.get("take")).toBe("500");
  });
});

describe("groupPipelineLeadsByStage", () => {
  const stages = [...PROCESS_STAGES, ...EXIT_STAGES];

  it("places DISQUALIFIED leads in the DISQUALIFIED column including JUNK intakeKind", () => {
    const leads = [
      { id: "1", leadStage: "NEW_LEAD", intakeKind: "REQUIREMENT" },
      {
        id: "2",
        leadStage: "DISQUALIFIED",
        intakeKind: "JUNK",
        leadNumber: "L-2026-00008",
      },
      { id: "3", leadStage: "CONTACTED", intakeKind: "SKIPPED" },
    ];
    const byStage = groupPipelineLeadsByStage(leads, stages);
    expect(byStage.DISQUALIFIED).toHaveLength(1);
    expect(byStage.DISQUALIFIED[0]?.leadNumber).toBe("L-2026-00008");
    expect(byStage.NEW_LEAD).toHaveLength(1);
    expect(byStage.CONTACTED).toHaveLength(1);
    const columnTotal = stages.reduce(
      (sum, stage) => sum + (byStage[stage]?.length ?? 0),
      0
    );
    expect(columnTotal).toBe(leads.length);
  });
});