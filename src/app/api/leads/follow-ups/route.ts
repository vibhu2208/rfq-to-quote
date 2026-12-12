import { NextRequest, NextResponse } from "next/server";
import { endOfDay, startOfDay } from "date-fns";
import { requireSession } from "@/lib/api";
import {
  followUpScopeCounts,
  listFollowUps,
  refreshOverdueFollowUps,
} from "@/lib/leads/follow-ups";

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") || "all";
  const mine = searchParams.get("mine") === "1";
  const includeCounts = searchParams.get("counts") !== "0";
  const now = new Date();

  let dueAfter: Date | undefined;
  let dueBefore: Date | undefined;
  let status: ("PENDING" | "OVERDUE" | "DONE" | "CANCELLED")[] | undefined;

  if (scope === "today") {
    dueAfter = startOfDay(now);
    dueBefore = endOfDay(now);
    status = ["PENDING", "OVERDUE"];
  } else if (scope === "overdue") {
    status = ["OVERDUE"];
  } else if (scope === "pending") {
    status = ["PENDING", "OVERDUE"];
  }

  const assignedToId =
    mine && session?.user?.id ? session.user.id : undefined;

  const countOpts = assignedToId ? { assignedToId } : undefined;

  await refreshOverdueFollowUps();

  const [items, counts] = await Promise.all([
    listFollowUps({
      assignedToId,
      status,
      dueAfter,
      dueBefore,
      take: 200,
    }),
    includeCounts ? followUpScopeCounts(countOpts) : Promise.resolve(null),
  ]);

  return NextResponse.json({
    items,
    ...(counts ? { counts } : {}),
  });
}
