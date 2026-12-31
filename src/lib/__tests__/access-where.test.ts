import { describe, expect, it } from "vitest";
import type { AccessScope } from "@/lib/access/scope";
import {
  invoiceScopeWhere,
  leadScopeWhere,
  partyScopeWhere,
  proformaScopeWhere,
  quoteScopeWhere,
} from "@/lib/access/where";
import { hasPermission, PERMISSIONS } from "@/lib/access/permissions";

function scope(partial: Partial<AccessScope> = {}): AccessScope {
  return {
    userId: "rep-1",
    organisationId: "org-1",
    roleCodes: ["SALES_REP"],
    permissions: [],
    accessVersion: 0,
    canViewAllLeads: false,
    canViewAllQuotes: false,
    canViewAllProformas: false,
    canViewAllInvoices: false,
    canViewAllParties: false,
    canViewAllTelemarketing: false,
    canViewAllCampaigns: false,
    canAssignLeads: false,
    canAssignTelemarketing: false,
    canManageUsers: false,
    canManageRoles: false,
    canManageAssignmentRules: false,
    ...partial,
  };
}

describe("access where builders", () => {
  it("restricts a sales rep to owned leads and hides unassigned rows", () => {
    expect(leadScopeWhere(scope())).toEqual({ assignedToUserId: "rep-1" });
  });

  it("lets view-all skip the owner filter", () => {
    expect(leadScopeWhere(scope({ canViewAllLeads: true }))).toEqual({});
    expect(quoteScopeWhere(scope({ canViewAllQuotes: true }))).toEqual({});
  });

  it("scopes quotes by ownerUserId", () => {
    expect(quoteScopeWhere(scope())).toEqual({ ownerUserId: "rep-1" });
  });

  it("joins proformas and invoices through the quote owner", () => {
    expect(proformaScopeWhere(scope())).toEqual({
      quote: { is: { ownerUserId: "rep-1" } },
    });
    expect(invoiceScopeWhere(scope())).toEqual({
      proformaInvoice: { is: { quote: { is: { ownerUserId: "rep-1" } } } },
    });
  });

  it("lets a rep see clients they created or that have in-scope work", () => {
    const where = partyScopeWhere(scope());
    expect(where).toEqual({
      OR: expect.arrayContaining([{ createdByUserId: "rep-1" }]),
    });
  });

  it("checks permission codes", () => {
    expect(hasPermission(["leads.assign"], PERMISSIONS.LEADS_ASSIGN)).toBe(true);
    expect(hasPermission(["leads.view_all"], PERMISSIONS.LEADS_ASSIGN)).toBe(false);
  });
});
