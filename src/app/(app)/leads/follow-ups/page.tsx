import {
  followUpItemsForScope,
  followUpListQueryForScope,
  parseFollowUpScope,
} from "@/lib/leads/follow-up-scope-cache";
import {
  ensureOverdueFollowUpsFresh,
  followUpScopeCounts,
  listFollowUps,
} from "@/lib/leads/follow-ups";
import {
  FollowUpsWorkbench,
  type FollowUpRow,
  type FollowUpScopeCounts,
} from "./follow-ups-workbench";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function scopeFromSearchParams(
  raw: Record<string, string | string[] | undefined>
): string | null {
  const value = raw.scope;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? null;
  return null;
}

function serializeListFollowUps(
  rows: Awaited<ReturnType<typeof listFollowUps>>
): FollowUpRow[] {
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    status: row.status,
    dueAt: row.dueAt.toISOString(),
    title: row.title,
    notes: row.notes,
    rfq: row.rfq,
    assignedTo: row.assignedTo,
  }));
}

export default async function FollowUpsPage({ searchParams }: Props) {
  const scope = parseFollowUpScope(scopeFromSearchParams(await searchParams));

  const listQuery = followUpListQueryForScope(scope);
  const [rawItems, counts] = await Promise.all([
    listFollowUps({ ...listQuery, take: 200 }),
    followUpScopeCounts(),
    ensureOverdueFollowUpsFresh({ force: true }),
  ]).then(([items, scopeCounts]) => [items, scopeCounts] as const);
  const items = followUpItemsForScope(rawItems, scope);

  return (
    <FollowUpsWorkbench
      initialScope={scope}
      initialItems={serializeListFollowUps(items)}
      initialCounts={counts as FollowUpScopeCounts}
    />
  );
}