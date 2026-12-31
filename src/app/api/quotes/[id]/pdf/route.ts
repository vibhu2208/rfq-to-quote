import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { quoteScopeWhere } from "@/lib/access/where";
import { BuyerRequiredError } from "@/lib/quote-buyer-required";
import { buildQuotePdfBuffer } from "@/lib/pdf/render-quote-buffer";
import {
  getCachedQuotePdf,
  quotePdfCacheKey,
  setCachedQuotePdf,
} from "@/lib/quote-pdf-cache";
import { serverTimingHeader } from "@/lib/server-timing";
import { quotePdfEtag } from "@/lib/quote-pdf-version";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: Params) {
  const started = performance.now();
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const preview = req.nextUrl.searchParams.get("preview") === "1";

  const { id } = await params;
  const dataStart = performance.now();
  const quote = await prisma.quote.findFirst({
    where: { id, ...quoteScopeWhere(scope) },
    include: {
      rfq: { select: { productSelections: true } },
      lineItems: {
        include: {
          product: { select: { code: true, hsnCode: true, name: true, description: true } },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
  const dataMs = performance.now() - dataStart;

  if (!quote) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const etag = quotePdfEtag(quote.id, quote.updatedAt);
  if (preview && req.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-cache",
      },
    });
  }

  try {
    const cacheKey = quotePdfCacheKey(quote.id, quote.updatedAt);
    const cached = getCachedQuotePdf(cacheKey);
    const renderStart = performance.now();
    let buffer: Buffer;
    let filename: string;
    if (cached) {
      buffer = cached.buffer;
      filename = cached.filename;
    } else {
      const built = await buildQuotePdfBuffer(quote, { preview });
      buffer = built.buffer;
      filename = built.filename;
      setCachedQuotePdf(cacheKey, { buffer, filename });
    }
    const renderMs = performance.now() - renderStart;
    const totalMs = performance.now() - started;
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
        "Server-Timing": serverTimingHeader({
          data: dataMs,
          render: renderMs,
          total: totalMs,
        }),
        ETag: etag,
        "Cache-Control": preview ? "private, no-cache" : "no-store",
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