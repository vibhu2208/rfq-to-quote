import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import {
  countEligibleBulkCampaignRecipients,
  type BulkCampaignRecipientMode,
} from "@/lib/campaigns/recipient-eligibility";
import { prisma } from "@/lib/prisma";

const querySchema = z.object({
  mode: z.enum(["TELEMARKETING", "LEADS"]),
});

export async function GET(req: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  const modeParam = new URL(req.url).searchParams.get("mode");
  const parsed = querySchema.safeParse({ mode: modeParam });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid mode" }, { status: 400 });
  }

  const count = await countEligibleBulkCampaignRecipients(
    prisma,
    parsed.data.mode as BulkCampaignRecipientMode
  );

  return NextResponse.json({ mode: parsed.data.mode, count });
}