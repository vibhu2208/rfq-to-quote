"use client";

import { useSession } from "next-auth/react";
import {
  canManageVendorsPermissions,
  hasPermission,
  PERMISSIONS,
} from "@/lib/access/permissions";

function useOptionalSession() {
  try {
    return useSession();
  } catch {
    return { data: null, status: "unauthenticated" as const };
  }
}

export function useCrmPermissions() {
  const { data, status } = useOptionalSession();
  const permissions = data?.user?.permissions;
  const ready = status !== "loading";
  const known = Array.isArray(permissions);

  const can = (code: string, fallback = false) => {
    if (!known) return fallback;
    return hasPermission(permissions, code);
  };

  return {
    ready,
    known,
    userId: data?.user?.id || "",
    canViewAllLeads: can(PERMISSIONS.LEADS_VIEW_ALL),
    canViewAllQuotes: can(PERMISSIONS.QUOTES_VIEW_ALL),
    canAssignLeads: can(PERMISSIONS.LEADS_ASSIGN, !known),
    canAssignTelemarketing: can(PERMISSIONS.TELEMARKETING_ASSIGN, !known),
    canManageUsers: can(PERMISSIONS.USERS_MANAGE),
    canManageAssignmentRules: can(PERMISSIONS.ASSIGNMENT_RULES_MANAGE, !known),
    canManageVendors: known ? canManageVendorsPermissions(permissions) : false,
  };
}
