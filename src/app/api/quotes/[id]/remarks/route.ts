import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findQuoteForScope, notFoundJson } from "@/lib/access/guards";
import { MAX_QUOTE_REMARKS_LENGTH } from "@/lib/quote-remarks";

const bodySchema = z.object({ remarks: z.string().max(MAX_QUOTE_REMARKS_LENGTH) });

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!(await findQuoteForScope(id, scope))) return notFoundJson();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  // Raw SQL on purpose: a Prisma update would bump updatedAt and make an open
  // quote editor report a save conflict.
  const count = await prisma.$executeRaw`
    UPDATE "Quote" SET "remarks" = ${parsed.data.remarks} WHERE "id" = ${id}
  `;
  if (count === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ remarks: parsed.data.remarks });
}
