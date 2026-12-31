import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findQuoteForScope, notFoundJson } from "@/lib/access/guards";
import { parseQuoteAttachmentApiPath } from "@/lib/quote-attachments";
import {
  deleteQuoteAttachmentFile,
  downloadQuoteAttachmentFile,
} from "@/lib/supabase-storage";

type Params = { params: Promise<{ id: string; attachmentId: string }> };

export const dynamic = "force-dynamic";

function dispositionName(name: string): string {
  return name.replace(/["\\]/g, "_");
}

async function idsForRequest(req: NextRequest, params: Params["params"]) {
  const parsed = parseQuoteAttachmentApiPath(req.nextUrl.pathname);
  if (parsed) return parsed;
  const { id, attachmentId } = await params;
  return { quoteId: id, attachmentId };
}

export async function GET(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { quoteId, attachmentId } = await idsForRequest(req, params);
  if (!(await findQuoteForScope(quoteId, scope))) return notFoundJson();
  const inline = req.nextUrl.searchParams.get("inline") === "1";
  const row = await prisma.quoteAttachment.findFirst({
    where: { id: attachmentId, quoteId },
  });
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let bytes: Uint8Array | null = row.data ? new Uint8Array(row.data) : null;
  if (!bytes || bytes.length === 0) {
    const stored = await prisma.$queryRaw<Array<{ storageKey: string }>>`
      SELECT "storageKey" FROM "QuoteAttachment" WHERE id = ${row.id}
    `;
    const storageKey = stored[0]?.storageKey;
    if (storageKey) bytes = await downloadQuoteAttachmentFile(storageKey);
  }

  if (!bytes || bytes.length <= 0) {
    return new NextResponse(row.note || "", {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${dispositionName(row.fileName || "note.txt")}"`,
      },
    });
  }

  const type = row.contentType || "application/octet-stream";
  const canInline = inline && (type.startsWith("image/") || type === "application/pdf" || type.startsWith("text/"));

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": type,
      "Content-Disposition": `${canInline ? "inline" : "attachment"}; filename="${dispositionName(row.fileName)}"`,
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { quoteId, attachmentId } = await idsForRequest(req, params);
  if (!(await findQuoteForScope(quoteId, scope))) return notFoundJson();
  const row = await prisma.quoteAttachment.findUnique({
    where: { id: attachmentId },
    select: { id: true, quoteId: true },
  });
  if (!row || row.quoteId !== quoteId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const stored = await prisma.$queryRaw<Array<{ storageKey: string }>>`
    SELECT "storageKey" FROM "QuoteAttachment" WHERE id = ${row.id}
  `;
  const storageKey = stored[0]?.storageKey;
  if (storageKey) {
    await deleteQuoteAttachmentFile(storageKey).catch(() => undefined);
  }
  await prisma.quoteAttachment.delete({ where: { id: row.id } });
  return NextResponse.json({ ok: true });
}
