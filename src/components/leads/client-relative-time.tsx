"use client";

import { useEffect, useState } from "react";
import { formatTelemarketingInstant } from "@/lib/telemarketing/datetime";
import { relativeTime } from "@/components/leads/leads-workbench-helpers";

/**
 * Relative follow-up labels use Date.now() — render a stable absolute stamp until
 * mount to avoid React hydration #418 on /leads.
 */
export function ClientRelativeTime({
  value,
  className,
}: {
  value: string | null | undefined;
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!value) {
    return (
      <span className={className}>—</span>
    );
  }

  const label = mounted
    ? relativeTime(value)
  : formatTelemarketingInstant(value, { withTime: true }) || "—";

  return <span className={className}>{label}</span>;
}