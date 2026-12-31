import { redirect } from "next/navigation";
import { AdminUsersWorkbench } from "@/components/admin/users-workbench";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  if (!scope) redirect("/login");
  if (!scope.canManageUsers) redirect("/dashboard");

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div>
        <h1 className="text-lg font-semibold text-dark-primary">Users</h1>
        <p className="text-sm text-mid-green">
          Create accounts, set roles, and suspend reps. Suspended reps keep
          historical quotes; their open leads move to Unassigned.
        </p>
      </div>
      <AdminUsersWorkbench />
    </div>
  );
}
