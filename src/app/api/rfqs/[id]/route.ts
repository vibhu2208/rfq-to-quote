import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findLeadForScope, notFoundJson } from "@/lib/access/guards";
import { leadScopeWhere } from "@/lib/access/where";
import { leadContactNormPatch } from "@/lib/leads/contact-norm";
import { normalizeStoredRfqCategories } from "@/lib/categories";
import { normalizeStoredCustomerIdentity } from "@/lib/email-text";

type Params = { params: Promise<{ id: string }> };

function withNormalizedCategories<T extends {
  parsedCategory: string | null;
  parsedSpecs: unknown;
}>(rfq: T): T {
  const normalized = normalizeStoredRfqCategories({
    parsedCategory: rfq.parsedCategory,
    parsedSpecs: rfq.parsedSpecs,
  });
  if (!normalized.changed) return rfq;
  return {
    ...rfq,
    parsedCategory: normalized.parsedCategory,
    parsedSpecs: normalized.parsedSpecs || rfq.parsedSpecs,
  };
}

/**
 * Heuristic-only identity repair on GET so the RFQ workspace critical path
 * stays DB-bound. Gemini signature extraction already runs on email ingest
 * (webhooks / IMAP) and must not gate workspace open.
 */
async function withNormalizedCustomerIdentity<
  T extends {
    id: string;
    rawText?: string | null;
    customerName?: string | null;
    customerCompany?: string | null;
    customerPhone?: string | null;
    customerEmail?: string | null;
  },
>(rfq: T): Promise<T> {
  const heuristic = normalizeStoredCustomerIdentity({
    rawText: rfq.rawText,
    customerName: rfq.customerName,
    customerCompany: rfq.customerCompany,
    customerPhone: rfq.customerPhone,
    customerEmail: rfq.customerEmail,
  });

  const next = {
    customerName: heuristic.customerName,
    customerCompany: heuristic.customerCompany,
    customerPhone: heuristic.customerPhone,
    customerEmail: heuristic.customerEmail,
  };

  const changed =
    next.customerName !== String(rfq.customerName || "").trim() ||
    next.customerCompany !== String(rfq.customerCompany || "").trim() ||
    next.customerPhone !== String(rfq.customerPhone || "").trim() ||
    next.customerEmail !== String(rfq.customerEmail || "").trim();

  if (!changed) return rfq;

  void prisma.rfq
    .update({
      where: { id: rfq.id },
      data: next,
    })
    .catch(() => {});

  return { ...rfq, ...next };
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const t0 = performance.now();
  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();
  const rfq = await prisma.rfq.findFirst({
    where: { id, ...leadScopeWhere(scope) },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        take: 80,
        select: {
          id: true,
          direction: true,
          channel: true,
          body: true,
          createdAt: true,
        },
      },
      quotes: {
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          quoteNumber: true,
          status: true,
          grandTotal: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });
  if (!rfq) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const withIdentity = await withNormalizedCustomerIdentity(rfq);
  const totalMs = performance.now() - t0;
  console.info(`[rfq-get] rfq=${id} total=${totalMs.toFixed(0)}ms`);
  const { withServerTiming } = await import("@/lib/server-timing");
  // Category repair stays response-only; identity persist fixes pre-signature leads.
  return withServerTiming(withNormalizedCategories(withIdentity), { total: totalMs });
}

const productSnapshotSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  description: z.string().optional().default(""),
  unit: z.string().optional().default("pcs"),
  offerPrice: z.number(),
  taxRate: z.number().optional().default(18),
});

const productSelectionsSchema = z.object({
  lineSelection: z.record(z.string(), z.string()).optional().default({}),
  selectionSource: z
    .record(z.string(), z.enum(["manual", "auto"]))
    .optional()
    .default({}),
  /** Map of RFQ lineNumber → vendorId whose quoted unit price should be used on convert. */
  lineVendorSelection: z.record(z.string(), z.string()).optional().default({}),
  selectedIds: z.array(z.string()).optional().default([]),
  extras: z
    .array(
      z.object({
        lineNumber: z.number().int().positive().optional(),
        product: productSnapshotSchema,
      })
    )
    .optional()
    .default([]),
  addedLines: z
    .array(
      z.object({
        lineNumber: z.number().int().positive(),
        description: z.string().min(1).max(300),
        quantity: z.number().positive().optional(),
        unit: z.string().max(20).optional(),
      })
    )
    .optional()
    .default([]),
  clearedLineNumbers: z.array(z.number().int().positive()).optional().default([]),
});

const patchSchema = z.object({
  status: z.enum(["NEW", "NEEDS_REVIEW", "PARSED", "QUOTED", "CLOSED"]).optional(),
  parsedCategory: z.string().nullable().optional(),
  customerName: z.string().optional(),
  customerEmail: z.string().optional(),
  customerPhone: z.string().optional(),
  customerCompany: z.string().optional(),
  productSelections: productSelectionsSchema.nullable().optional(),
});

export async function PATCH(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();
  const body = await req.json().catch(() => null);
  if (body == null || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { productSelections, ...rest } = parsed.data;

  try {
    if (Object.keys(rest).length > 0) {
      await prisma.rfq.update({
        where: { id },
        data: {
          ...rest,
          ...leadContactNormPatch({
            customerEmail: rest.customerEmail,
            customerPhone: rest.customerPhone,
          }),
        },
      });
    }

    if (productSelections !== undefined) {
      if (productSelections === null) {
        await prisma.$executeRaw`
          UPDATE "Rfq" SET "productSelections" = NULL, "updatedAt" = NOW() WHERE id = ${id}
        `;
      } else {
        await prisma.$executeRaw`
          UPDATE "Rfq"
          SET "productSelections" = ${JSON.stringify(productSelections)}::jsonb,
              "updatedAt" = NOW()
          WHERE id = ${id}
        `;
      }
    }

    const rfq = await prisma.rfq.findUnique({
      where: { id },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          take: 80,
          select: {
            id: true,
            direction: true,
            channel: true,
            body: true,
            createdAt: true,
          },
        },
        quotes: {
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            quoteNumber: true,
            status: true,
            grandTotal: true,
          },
        },
      },
    });
    if (!rfq) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const rows = await prisma.$queryRaw<Array<{ productSelections: unknown }>>`
      SELECT "productSelections" FROM "Rfq" WHERE id = ${id}
    `;

    return NextResponse.json({
      ...withNormalizedCategories(rfq),
      productSelections: rows[0]?.productSelections ?? null,
    });
  } catch {
    return NextResponse.json({ error: "Update failed" }, { status: 400 });
  }
}
