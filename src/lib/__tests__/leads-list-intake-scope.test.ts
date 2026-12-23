import { describe, expect, it } from "vitest";
import { buildLeadWhere } from "@/lib/leads/filters";
import {
  buildLeadsStageCountWhere,
  LEADS_TABLE_DEFAULT_INTAKE_KIND,
} from "@/lib/leads/list-intake-scope";
import {
  buildLeadsSearchParams,
  defaultWorkbenchIntakeKind,
} from "@/lib/leads/query";
import { PIPELINE_LEADS_FETCH_URL } from "@/lib/leads/pipeline-filter";

describe("leads table / pipeline intake scope", () => {
  it("defaults workbench and pipeline fetches to the same intakeKind", () => {
    expect(defaultWorkbenchIntakeKind()).toBe(LEADS_TABLE_DEFAULT_INTAKE_KIND);
    const pipelineUrl = new URL(PIPELINE_LEADS_FETCH_URL, "http://localhost");
    expect(pipelineUrl.searchParams.get("intakeKind")).toBe(
      LEADS_TABLE_DEFAULT_INTAKE_KIND
    );

    const workbenchParams = buildLeadsSearchParams({
      intakeKind: defaultWorkbenchIntakeKind(),
    });
    expect(workbenchParams.get("intakeKind")).toBe(
      LEADS_TABLE_DEFAULT_INTAKE_KIND
    );
  });

  it("includes JUNK/SKIPPED in default stage scope unlike REQUIREMENT-only", () => {
    const allIntakes = buildLeadWhere({
      intakeKind: LEADS_TABLE_DEFAULT_INTAKE_KIND,
      stage: "DISQUALIFIED",
    });
    const requirementOnly = buildLeadWhere({
      intakeKind: "REQUIREMENT",
      stage: "DISQUALIFIED",
    });

    expect(JSON.stringify(allIntakes)).not.toEqual(
      JSON.stringify(requirementOnly)
    );
    expect(buildLeadsStageCountWhere({ stage: "DISQUALIFIED" })).toEqual(
      allIntakes
    );
  });
});