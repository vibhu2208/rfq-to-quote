import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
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

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const followUpScope = parseFollowUpScope(searchParams.get("scope"));
  const mine = searchParams.get("mine") === "1";
  const includeCounts = searchParams.get("counts") !== "0";
  const now = new Date();
  const { dueAfter, dueBefore, status } = followUpListQueryForScope(
    followUpScope,
    now
  );

  const assignedToId =
    mine && session?.user?.id ? session.user.id : undefined;
  const ownerUserId = scope.canViewAllLeads ? undefined : scope.userId;

  const countOpts =
    assignedToId || ownerUserId
      ? { assignedToId, ownerUserId }
      : undefined;

  const [rawItems, counts] = await Promise.all([
    listFollowUps({
      assignedToId,
      ownerUserId,
      status,
      dueAfter,
      dueBefore,
      take: 200,
    }),
    includeCounts ? followUpScopeCounts(countOpts) : Promise.resolve(null),
    ensureOverdueFollowUpsFresh(),
  ]).then(([items, scopeCounts]) => [items, scopeCounts] as const);
  const items = followUpItemsForScope(rawItems, followUpScope, now);

  return NextResponse.json({
    items,
    ...(counts ? { counts } : {}),
  });
}
