import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import {
  followUpItemsForScope,
  followUpListQueryForScope,
  parseFollowUpScope,
} from "@/lib/leads/follow-up-scope-cache";
import {
  followUpScopeCounts,
  listFollowUps,
  refreshOverdueFollowUps,
} from "@/lib/leads/follow-ups";

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const scope = parseFollowUpScope(searchParams.get("scope"));
  const mine = searchParams.get("mine") === "1";
  const includeCounts = searchParams.get("counts") !== "0";
  const now = new Date();
  const { dueAfter, dueBefore, status } = followUpListQueryForScope(
    scope,
    now
  );

  const assignedToId =
    mine && session?.user?.id ? session.user.id : undefined;

  const countOpts = assignedToId ? { assignedToId } : undefined;

  await refreshOverdueFollowUps();

  const [rawItems, counts] = await Promise.all([
    listFollowUps({
      assignedToId,
      status,
      dueAfter,
      dueBefore,
      take: 200,
    }),
    includeCounts ? followUpScopeCounts(countOpts) : Promise.resolve(null),
  ]);
  const items = followUpItemsForScope(rawItems, scope, now);

  return NextResponse.json({
    items,
    ...(counts ? { counts } : {}),
  });
}
