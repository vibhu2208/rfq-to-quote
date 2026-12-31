import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import {
  andWhere,
  leadScopeWhere,
  telemarketingScopeWhere,
} from "@/lib/access/where";
import {
  countEligibleBulkCampaignRecipients,
  type BulkCampaignRecipientMode,
} from "@/lib/campaigns/recipient-eligibility";
import { prisma } from "@/lib/prisma";

const querySchema = z.object({
  mode: z.enum(["TELEMARKETING", "LEADS"]),
});

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const modeParam = new URL(req.url).searchParams.get("mode");
  const parsed = querySchema.safeParse({ mode: modeParam });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid mode" }, { status: 400 });
  }

  const scopeWhere =
    parsed.data.mode === "TELEMARKETING"
      ? andWhere(
          telemarketingScopeWhere(scope),
          scope.canAssignTelemarketing ? {} : { assignedToUserId: scope.userId }
        )
      : andWhere(
          leadScopeWhere(scope),
          scope.canAssignTelemarketing ? {} : { assignedToUserId: scope.userId }
        );

  const count = await countEligibleBulkCampaignRecipients(
    prisma,
    parsed.data.mode as BulkCampaignRecipientMode,
    undefined,
    scopeWhere
  );

  return NextResponse.json({ mode: parsed.data.mode, count });
}