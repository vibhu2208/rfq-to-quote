"use client";

import { LeadsWorkbench } from "@/components/leads/leads-workbench";
import {
  HOT_LEADS_WORKBENCH_SUBTITLE,
  HOT_LEADS_WORKBENCH_TITLE,
} from "@/lib/leads/hot-leads-copy";

export default function HotLeadsPage() {
  return (
    <LeadsWorkbench
      title={HOT_LEADS_WORKBENCH_TITLE}
      subtitle={HOT_LEADS_WORKBENCH_SUBTITLE}
      presetQuery={{ hotOnly: "1" }}
    />
  );
}
