"use client";

import { useQuery } from "@tanstack/react-query";
import {
  leadDrawerDetailQueryOptions,
  type LeadDrawerDetailPlaceholder,
} from "@/lib/leads/drawer-seed";
import { fetchLeadDetail, leadsKeys } from "@/lib/leads/query";

export function useLeadDetail(
  leadId: string | null,
  opts?: {
    view?: "drawer" | "full";
    enabled?: boolean;
    drawerPlaceholder?: LeadDrawerDetailPlaceholder;
  }
) {
  const view = opts?.view ?? "drawer";
  const enabled = Boolean(leadId) && (opts?.enabled ?? true);

  const drawerOptions =
    view === "drawer" && leadId
      ? leadDrawerDetailQueryOptions(leadId, {
          enabled,
          placeholderData: opts?.drawerPlaceholder,
        })
      : null;

  return useQuery(
    drawerOptions ?? {
      queryKey: leadsKeys.detail(leadId || "__none__", view),
      queryFn: () => fetchLeadDetail(leadId as string, view),
      enabled,
    }
  );
}
