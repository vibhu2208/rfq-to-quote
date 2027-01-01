import type { Session } from "next-auth";
import { loadAccessClaims } from "@/lib/access/claims";
import {
  canManageVendorsPermissions,
  hasPermission,
  PERMISSIONS,
} from "@/lib/access/permissions";

/** Vendor mapping admin: explicit `vendors.manage` or legacy OWNER/MANAGER JWT with assignment rules only. */
export function canManageVendors(scope: { permissions: readonly string[] }): boolean {
  return canManageVendorsPermissions(scope.permissions);
}

export type AccessScope = {
  userId: string;
  organisationId: string;
  roleCodes: string[];
  permissions: string[];
  accessVersion: number;
  canViewAllLeads: boolean;
  canViewAllQuotes: boolean;
  canViewAllProformas: boolean;
  canViewAllInvoices: boolean;
  canViewAllParties: boolean;
  canViewAllTelemarketing: boolean;
  canViewAllCampaigns: boolean;
  canAssignLeads: boolean;
  canAssignTelemarketing: boolean;
  canManageUsers: boolean;
  canManageRoles: boolean;
  canManageAssignmentRules: boolean;
  canManageVendors: boolean;
};

function scopeFromClaims(
  userId: string,
  claims: {
    organisationId: string;
    roleCodes: string[];
    permissions: string[];
    accessVersion: number;
  }
): AccessScope {
  const permissions = claims.permissions;
  return {
    userId,
    organisationId: claims.organisationId,
    roleCodes: claims.roleCodes,
    permissions,
    accessVersion: claims.accessVersion,
    canViewAllLeads: hasPermission(permissions, PERMISSIONS.LEADS_VIEW_ALL),
    canViewAllQuotes: hasPermission(permissions, PERMISSIONS.QUOTES_VIEW_ALL),
    canViewAllProformas: hasPermission(permissions, PERMISSIONS.PROFORMAS_VIEW_ALL),
    canViewAllInvoices: hasPermission(permissions, PERMISSIONS.INVOICES_VIEW_ALL),
    canViewAllParties: hasPermission(permissions, PERMISSIONS.PARTIES_VIEW_ALL),
    canViewAllTelemarketing: hasPermission(
      permissions,
      PERMISSIONS.TELEMARKETING_VIEW_ALL
    ),
    canViewAllCampaigns: hasPermission(permissions, PERMISSIONS.CAMPAIGNS_VIEW_ALL),
    canAssignLeads: hasPermission(permissions, PERMISSIONS.LEADS_ASSIGN),
    canAssignTelemarketing: hasPermission(
      permissions,
      PERMISSIONS.TELEMARKETING_ASSIGN
    ),
    canManageUsers: hasPermission(permissions, PERMISSIONS.USERS_MANAGE),
    canManageRoles: hasPermission(permissions, PERMISSIONS.ROLES_MANAGE),
    canManageAssignmentRules: hasPermission(
      permissions,
      PERMISSIONS.ASSIGNMENT_RULES_MANAGE
    ),
    canManageVendors: canManageVendors({ permissions }),
  };
}

/**
 * Resolve CRM access scope from the session JWT.
 * Legacy tokens without permission claims load once from the DB so a deploy
 * does not hide records until every user re-logs in.
 */
export async function getAccessScope(
  session: Session | null
): Promise<AccessScope | null> {
  const userId = session?.user?.id;
  if (!userId) return null;

  const permissions = session.user.permissions;
  if (Array.isArray(permissions)) {
    return scopeFromClaims(userId, {
      organisationId: session.user.organisationId || "",
      roleCodes: session.user.roleCodes || [],
      permissions,
      accessVersion: session.user.accessVersion ?? 0,
    });
  }

  return getAccessScopeForUserId(userId);
}

/** Scope for a known user id (copilot tools, cache loaders). */
export async function getAccessScopeForUserId(
  userId: string | undefined
): Promise<AccessScope | null> {
  if (!userId) return null;
  const claims = await loadAccessClaims(userId);
  if (!claims) return null;
  return scopeFromClaims(userId, claims);
}

export function scopeHasPermission(scope: AccessScope, code: string): boolean {
  return hasPermission(scope.permissions, code);
}
