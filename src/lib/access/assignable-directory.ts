import type { AccessScope } from "@/lib/access/scope";
import { hasPermission, PERMISSIONS } from "@/lib/access/permissions";

/** May list organisation users (ids, names, emails) for assignment pickers. */
export function canListOrgUsersForAssignment(scope: AccessScope): boolean {
  return (
    hasPermission(scope.permissions, PERMISSIONS.LEADS_ASSIGN) ||
    hasPermission(scope.permissions, PERMISSIONS.TELEMARKETING_ASSIGN) ||
    hasPermission(scope.permissions, PERMISSIONS.USERS_MANAGE)
  );
}