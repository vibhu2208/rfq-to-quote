import { describe, expect, it } from "vitest";
import { canManageVendors } from "@/lib/access/scope";
import { PERMISSIONS } from "@/lib/access/permissions";

describe("canManageVendors", () => {
  it("allows managers with assignment_rules.manage only (pre–vendors.manage JWT)", () => {
    expect(
      canManageVendors({
        permissions: [PERMISSIONS.ASSIGNMENT_RULES_MANAGE],
      })
    ).toBe(true);
  });

  it("allows explicit vendors.manage", () => {
    expect(
      canManageVendors({
        permissions: [PERMISSIONS.VENDORS_MANAGE],
      })
    ).toBe(true);
  });

  it("denies SALES_REP-style tokens (no vendor or assignment-rule manage)", () => {
    expect(
      canManageVendors({
        permissions: [],
      })
    ).toBe(false);
    expect(
      canManageVendors({
        permissions: [PERMISSIONS.LEADS_ASSIGN, PERMISSIONS.QUOTES_VIEW_ALL],
      })
    ).toBe(false);
  });
});