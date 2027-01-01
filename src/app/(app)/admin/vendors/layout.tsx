import { redirect } from "next/navigation";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";
import { hasPermission, PERMISSIONS } from "@/lib/access/permissions";

export const dynamic = "force-dynamic";

export default async function AdminVendorsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  if (!scope) redirect("/login");
  if (!hasPermission(scope.permissions, PERMISSIONS.VENDORS_MANAGE)) {
    redirect("/dashboard");
  }
  return children;
}