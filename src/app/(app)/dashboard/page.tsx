import { redirect } from "next/navigation";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { loadDashboardPageData } from "@/lib/dashboard/page-data";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  if (!scope) {
    redirect("/login");
  }

  const initial = await loadDashboardPageData(scope);
  return <DashboardShell initial={initial} />;
}