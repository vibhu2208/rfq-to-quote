import { describe, expect, it, vi } from "vitest";
import type { AccessScope } from "@/lib/access/scope";
import { partyScopeWhere } from "@/lib/access/where";
import { mergePartyScopeWhere } from "@/lib/access/party-scope-ids";

function ownerScope(): AccessScope {
  return {
    userId: "owner-1",
    organisationId: "org-1",
    roleCodes: ["OWNER"],
    permissions: ["parties.view_all"],
    accessVersion: 0,
    canViewAllLeads: true,
    canViewAllQuotes: true,
    canViewAllProformas: true,
    canViewAllInvoices: true,
    canViewAllParties: true,
    canViewAllTelemarketing: true,
    canViewAllCampaigns: true,
    canAssignLeads: true,
    canAssignTelemarketing: true,
    canManageUsers: true,
    canManageRoles: true,
    canManageAssignmentRules: true,
  };
}

describe("party scope id merge", () => {
  it("leaves view-all lists unscoped (no nested some)", () => {
    expect(partyScopeWhere(ownerScope())).toEqual({});
    expect(
      mergePartyScopeWhere({ organisationId: "org-1", active: true }, null)
    ).toEqual({ organisationId: "org-1", active: true });
  });

  it("merges a resolved id list for restricted actors", () => {
    const merged = mergePartyScopeWhere(
      { organisationId: "org-1" },
      { id: { in: ["p1", "p2"] } }
    );
    expect(merged).toEqual({
      AND: [{ organisationId: "org-1" }, { id: { in: ["p1", "p2"] } }],
    });
  });
});

describe("partyScopeIdWhere", () => {
  it("skips the id pre-query when the actor can view all parties", async () => {
    const queryRaw = vi.fn();
    const { partyScopeIdWhere } = await import("@/lib/access/party-scope-ids");
    const out = await partyScopeIdWhere(
      { $queryRaw: queryRaw } as never,
      ownerScope(),
      "org-1"
    );
    expect(out).toBeNull();
    expect(queryRaw).not.toHaveBeenCalled();
  });
});