import { describe, expect, it } from "vitest";
import { andWhere, leadScopeWhere } from "@/lib/access/where";
import type { AccessScope } from "@/lib/access/scope";
import { buildLeadWhere } from "@/lib/leads/filters";
import { buildLeadTextSearchWhere } from "@/lib/leads/text-search";

function salesRepScope(): AccessScope {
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
  };
}

describe("buildLeadTextSearchWhere", () => {
  it("uses indexed norm columns for email and phone-shaped queries", () => {
    const email = buildLeadTextSearchWhere("Buyer@Example.com");
    expect(email).toEqual({
      OR: expect.arrayContaining([
        { customerEmailNorm: "buyer@example.com" },
        expect.objectContaining({
          customerEmail: expect.objectContaining({ contains: "Buyer@Example.com" }),
        }),
      ]),
    });

    const phone = buildLeadTextSearchWhere("9876543210");
    expect(phone).toEqual({
      OR: expect.arrayContaining([{ customerPhoneNorm: "9876543210" }]),
    });
  });

  it("prefix-matches lead numbers before broad contains clauses", () => {
    const where = buildLeadTextSearchWhere("L-2026");
    expect(where?.OR?.[0]).toEqual({
      leadNumber: { startsWith: "L-2026", mode: "insensitive" },
    });
  });
});

describe("buildLeadWhere with SALES_REP scope", () => {
  it("still applies assignee scope when combined", () => {
    const filters = { q: "acme", mineUserId: "rep-1", assignedToUserId: "me" as const };
    const scoped = andWhere(buildLeadWhere(filters), leadScopeWhere(salesRepScope()));
    expect(scoped).toEqual({
      AND: [
        expect.objectContaining({
          AND: expect.arrayContaining([
            buildLeadTextSearchWhere("acme")!,
            { assignedToUserId: "rep-1" },
          ]),
        }),
        { assignedToUserId: "rep-1" },
      ],
    });
  });
});