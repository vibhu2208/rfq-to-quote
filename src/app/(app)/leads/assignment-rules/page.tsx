import { redirect } from "next/navigation";
import { AssignmentRulesWorkbench } from "@/components/leads/assignment-rules-workbench";
import { loadAssignmentRulesPageData } from "@/lib/leads/assignment-rules-page-data";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";

export const dynamic = "force-dynamic";

export default async function AssignmentRulesPage() {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  if (!scope) redirect("/login");
  if (!scope.canManageAssignmentRules) redirect("/leads");

  const { rules, users } = await loadAssignmentRulesPageData(scope.organisationId);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div>
        <h1 className="text-lg font-semibold text-dark-primary">
          Assignment Rules
        </h1>
        <p className="text-sm text-mid-green">
          Round-robin, category, geography, and workload-based ownership
        </p>
      </div>

      <AssignmentRulesWorkbench initialRules={rules} initialUsers={users} />
    </div>
  );
}
