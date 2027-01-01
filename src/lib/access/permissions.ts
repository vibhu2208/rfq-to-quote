export const PERMISSIONS = {
  LEADS_VIEW_ALL: "leads.view_all",
  LEADS_ASSIGN: "leads.assign",
  QUOTES_VIEW_ALL: "quotes.view_all",
  PROFORMAS_VIEW_ALL: "proformas.view_all",
  INVOICES_VIEW_ALL: "invoices.view_all",
  PARTIES_VIEW_ALL: "parties.view_all",
  TELEMARKETING_VIEW_ALL: "telemarketing.view_all",
  TELEMARKETING_ASSIGN: "telemarketing.assign",
  CAMPAIGNS_VIEW_ALL: "campaigns.view_all",
  USERS_MANAGE: "users.manage",
  ROLES_MANAGE: "roles.manage",
  ASSIGNMENT_RULES_MANAGE: "assignment_rules.manage",
  VENDORS_MANAGE: "vendors.manage",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_CRM_PERMISSIONS: PermissionCode[] = Object.values(PERMISSIONS);

export const MANAGER_CRM_PERMISSIONS: PermissionCode[] = [
  PERMISSIONS.LEADS_VIEW_ALL,
  PERMISSIONS.LEADS_ASSIGN,
  PERMISSIONS.QUOTES_VIEW_ALL,
  PERMISSIONS.PROFORMAS_VIEW_ALL,
  PERMISSIONS.INVOICES_VIEW_ALL,
  PERMISSIONS.PARTIES_VIEW_ALL,
  PERMISSIONS.TELEMARKETING_VIEW_ALL,
  PERMISSIONS.TELEMARKETING_ASSIGN,
  PERMISSIONS.CAMPAIGNS_VIEW_ALL,
  PERMISSIONS.ASSIGNMENT_RULES_MANAGE,
  PERMISSIONS.VENDORS_MANAGE,
];

export function hasPermission(
  permissions: readonly string[] | undefined,
  code: string
): boolean {
  return Boolean(permissions?.includes(code));
}

/** JWT-only check (no DB): vendors.manage or legacy assignment_rules.manage. */
export function canManageVendorsPermissions(
  permissions: readonly string[] | undefined
): boolean {
  return (
    hasPermission(permissions, PERMISSIONS.VENDORS_MANAGE) ||
    hasPermission(permissions, PERMISSIONS.ASSIGNMENT_RULES_MANAGE)
  );
}
