import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { proformaScopeWhere } from "@/lib/access/where";
import { buildProformaPdfBuffer } from "@/lib/pdf/render-proforma-buffer";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  try {
    const proforma = await prisma.proformaInvoice.findFirst({
      where: { id, ...proformaScopeWhere(scope) },
      include: {
        party: true,
        quote: {
          select: { buyerName: true, buyerCompany: true },
        },
        lines: { orderBy: { lineNumber: "asc" } },
      },
    });

    if (!proforma) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { buffer, filename } = await buildProformaPdfBuffer(proforma);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("[proforma-pdf]", err);
    return NextResponse.json({ error: "PDF generation failed" }, { status: 500 });
  }
}