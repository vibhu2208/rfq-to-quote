import { redirect } from "next/navigation";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { canManageVendors, getAccessScope } from "@/lib/access/scope";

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
  if (!canManageVendors(scope)) {
    redirect("/dashboard");
  }
  return children;
}