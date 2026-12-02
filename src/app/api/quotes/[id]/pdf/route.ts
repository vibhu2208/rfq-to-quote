import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { BuyerRequiredError } from "@/lib/quote-buyer-required";
import { buildQuotePdfBuffer } from "@/lib/pdf/render-quote-buffer";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: Params) {
  const { error } = await requireSession();
  if (error) return error;

  const preview = req.nextUrl.searchParams.get("preview") === "1";

  const { id } = await params;
  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      lineItems: {
        include: { product: { select: { code: true, hsnCode: true } } },
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  if (!quote) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const { buffer, filename } = await buildQuotePdfBuffer(quote, { preview });
    const safeName = path.basename(filename);

    try {
      const dir = path.join(process.cwd(), "generated", "quotes");
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, safeName), buffer);
    } catch (persistErr) {
      // Serving the PDF must not depend on local disk (e.g. ephemeral hosts).
      console.warn("Quote PDF cache write skipped", persistErr);
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": preview
          ? `inline; filename="${safeName}"`
          : `attachment; filename="${safeName}"`,
      },
    });
  } catch (e) {
    if (e instanceof BuyerRequiredError) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    const message = e instanceof Error ? e.message : "PDF generation failed";
    console.error("Quote PDF failed", e);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
