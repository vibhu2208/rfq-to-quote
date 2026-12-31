import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await prisma.savedLeadView.findMany({
    where: { userId: scope.userId },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });

  return NextResponse.json({ items });
}

const createSchema = z.object({
  name: z.string().min(1),
  filters: z.record(z.string(), z.unknown()).optional().default({}),
  columns: z.array(z.string()).optional().default([]),
  isDefault: z.boolean().optional().default(false),
});

function normalizeSavedViewName(name: string) {
  return name.trim();
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const name = normalizeSavedViewName(parsed.data.name);
  if (!name) {
    return NextResponse.json({ error: "View name is required" }, { status: 400 });
  }

  const userId = scope.userId;
  const viewData = {
    filters: parsed.data.filters as Prisma.InputJsonValue,
    columns: parsed.data.columns as Prisma.InputJsonValue,
    isDefault: parsed.data.isDefault,
  };

  try {
    if (parsed.data.isDefault) {
      await prisma.savedLeadView.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const existing = await prisma.savedLeadView.findFirst({
      where: { userId, name },
    });

    if (existing) {
      const item = await prisma.savedLeadView.update({
        where: { id: existing.id },
        data: viewData,
      });
      return NextResponse.json(item, { status: 200 });
    }

    const item = await prisma.savedLeadView.create({
      data: {
        userId,
        name,
        ...viewData,
      },
    });

    return NextResponse.json(item, { status: 201 });
  } catch (err) {
    console.error("POST /api/leads/saved-views failed:", err);
    return NextResponse.json(
      { error: "Could not save view. Try again." },
      { status: 500 }
    );
  }
}