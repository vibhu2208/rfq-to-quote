import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { invoiceScopeWhere } from "@/lib/access/where";
import { buildInvoicePdfBuffer } from "@/lib/pdf/render-invoice-buffer";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  try {
    const invoice = await prisma.invoice.findFirst({
      where: { id, ...invoiceScopeWhere(scope) },
      include: {
        party: true,
        lines: {
          include: { product: { select: { code: true } } },
          orderBy: { lineNumber: "asc" },
        },
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { buffer, filename } = await buildInvoicePdfBuffer(invoice);

    const dir = path.join(process.cwd(), "generated", "invoices");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, filename), buffer);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("GET /api/invoices/[id]/pdf failed", err);
    const message = err instanceof Error ? err.message : "PDF generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
