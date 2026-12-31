import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { forbiddenJson } from "@/lib/access/guards";
import { prisma } from "@/lib/prisma";
import { upsertAssignmentRule } from "@/lib/leads/assignment";

export async function GET() {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!scope.canManageAssignmentRules) return forbiddenJson();

  const items = await prisma.leadAssignmentRule.findMany({
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      type: true,
      active: true,
      priority: true,
      config: true,
    },
  });

  return NextResponse.json({ items });
}

const schema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  type: z.enum(["ROUND_ROBIN", "CATEGORY", "GEOGRAPHY", "WORKLOAD"]),
  active: z.boolean().optional(),
  priority: z.number().int().optional(),
  organisationId: z.string().nullable().optional(),
  config: z
    .object({
      userIds: z.array(z.string()).optional(),
      categoryKeywords: z.array(z.string()).optional(),
      states: z.array(z.string()).optional(),
      cities: z.array(z.string()).optional(),
      lastIndex: z.number().optional(),
    })
    .optional()
    .default({}),
});

export async function POST(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!scope.canManageAssignmentRules) return forbiddenJson();

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const item = await upsertAssignmentRule({
    ...parsed.data,
    createdById: session?.user?.id,
  });

  return NextResponse.json(item, { status: parsed.data.id ? 200 : 201 });
}

export async function DELETE(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!scope.canManageAssignmentRules) return forbiddenJson();

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await prisma.leadAssignmentRule.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
