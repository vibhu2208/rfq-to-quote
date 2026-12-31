import { redirect } from "next/navigation";
import { LeadsWorkbench } from "@/components/leads/leads-workbench";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";

export const dynamic = "force-dynamic";

export default async function MyLeadsPage() {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  if (!scope) redirect("/login");
  if (!scope.canViewAllLeads) redirect("/leads");

  return (
    <LeadsWorkbench title="My Leads" presetQuery={{ mine: "1" }} />
  );
}
