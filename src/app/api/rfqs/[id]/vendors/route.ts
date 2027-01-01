import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findLeadForScope, notFoundJson } from "@/lib/access/guards";
import { normalizeStoredRfqCategories } from "@/lib/categories";
import type { VendorMatch } from "@/lib/vendor-match";
import { matchVendorsToRfq } from "@/lib/vendor-match-server";
import { getOutreachMapForRfq } from "@/lib/vendor-outreach";
import { withServerTiming } from "@/lib/server-timing";
import {
  getWorkspaceVendorMatch,
  setWorkspaceVendorMatch,
} from "@/lib/rfq-workspace-match-cache";
import {
  outreachSupplementVendorSelect,
  rfqVendorMatchRfqSelect,
} from "@/lib/vendors/detail-select";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function contactsFromVendor(vendor: {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  whatsappId: string | null;
  contacts: Array<{
    id: string;
    name: string;
    email: string;
    phone: string;
    role: string;
    isPrimary: boolean;
    vendorCategoryId: string | null;
  }>;
}): VendorMatch["vendor"]["contacts"] {
  const mapped =
    vendor.contacts.length > 0
      ? vendor.contacts.map((contact) => ({
          id: contact.id,
          name: contact.name || "",
          email: contact.email || "",
          phone: contact.phone || "",
          role: contact.role || "",
          isPrimary: contact.isPrimary,
          vendorCategoryId: contact.vendorCategoryId,
        }))
      : [];

  const vendorWa = (vendor.whatsappId || vendor.phone || "").trim();
  const hasPhone = mapped.some((contact) => Boolean(contact.phone));
  if (vendorWa && !hasPhone) {
    mapped.push({
      id: `vendor-${vendor.id}-wa`,
      name: vendor.name,
      email: vendor.email || "",
      phone: vendorWa,
      role: "WhatsApp",
      isPrimary: mapped.length === 0,
      vendorCategoryId: null,
    });
  } else if (mapped.length === 0 && (vendor.email || vendorWa)) {
    mapped.push({
      id: `vendor-${vendor.id}`,
      name: vendor.name,
      email: vendor.email || "",
      phone: vendorWa,
      role: "",
      isPrimary: true,
      vendorCategoryId: null,
    });
  }
  return mapped;
}

/** Deterministic vendor matching from parsed RFQ fields — no AI call. */
export async function GET(_request: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const t0 = performance.now();
  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();
  const parallelStart = performance.now();
  const [rfq, outreaches] = await Promise.all([
    prisma.rfq.findUnique({ where: { id }, select: rfqVendorMatchRfqSelect }),
    getOutreachMapForRfq(id),
  ]);
  const parallelMs = performance.now() - parallelStart;
  if (!rfq) {
    return NextResponse.json({ error: "RFQ not found" }, { status: 404 });
  }

  const normalized = normalizeStoredRfqCategories({
    parsedCategory: rfq.parsedCategory,
    parsedSpecs: rfq.parsedSpecs,
  });

  const rfqMs = parallelMs;
  const outreachMs = parallelMs;

  const vendorInput = {
    parsedCategory: normalized.parsedCategory || rfq.parsedCategory,
    parsedSpecs: normalized.parsedSpecs || rfq.parsedSpecs,
    subject: rfq.subject,
    rawText: rfq.rawText,
  };

  const matchStart = performance.now();
  type VendorMatchResult = Awaited<ReturnType<typeof matchVendorsToRfq>>;
  const useVendorMatchCache = !normalized.changed;
  let result = useVendorMatchCache
    ? getWorkspaceVendorMatch<VendorMatchResult>(id, rfq.updatedAt)
    : null;
  const vendorMatchCached = Boolean(result);
  if (!result) {
    result = await matchVendorsToRfq(vendorInput);
    setWorkspaceVendorMatch(id, rfq.updatedAt, result);
  }
  const matchMs = performance.now() - matchStart;
  const matchedIds = new Set(result.matches.map((match) => match.vendor.id));
  const matches = result.matches.map((match) => ({
    ...match,
    outreach: outreaches.get(match.vendor.id) || null,
  }));

  // Keep vendors that were already contacted even if category rematch drops them.
  const missingOutreachVendorIds = [...outreaches.keys()].filter(
    (vendorId) => !matchedIds.has(vendorId)
  );
  if (missingOutreachVendorIds.length > 0) {
    const vendors = await prisma.vendor.findMany({
      where: { id: { in: missingOutreachVendorIds } },
      select: outreachSupplementVendorSelect,
    });
    for (const vendor of vendors) {
      const outreach = outreaches.get(vendor.id);
      const categoryRow = vendor.categories[0];
      const quotedLines = outreach?.quotedLineItems || [];
      matches.push({
        vendor: {
          id: vendor.id,
          name: vendor.name,
          phone: vendor.phone || "",
          email: vendor.email || "",
          whatsappId: vendor.whatsappId || "",
          preferredChannel: vendor.preferredChannel,
          contacts: contactsFromVendor(vendor),
        },
        category: categoryRow?.category || "Contacted",
        subcategory: categoryRow?.subcategory || "",
        matchedKeywords: [],
        score: 0,
        productKey: result.productKey,
        lastPrice:
          outreach?.quotedTotal ??
          outreach?.quotedPrice ??
          (quotedLines.length === 1 ? quotedLines[0].unitPrice : null),
        lastQuotedAt: outreach?.repliedAt || outreach?.sentAt || null,
        matchedLines: quotedLines.map((line) => ({
          lineNumber: line.lineNumber,
          description: line.description,
          quantity: line.quantity,
          unit: line.unit,
          unitPrice: line.unitPrice,
          lineTotal: line.lineTotal,
          productKey: result.productKey,
        })),
        estimatedTotal:
          outreach?.quotedTotal ??
          (quotedLines.length > 0
            ? quotedLines.reduce((sum, line) => sum + line.lineTotal, 0)
            : outreach?.quotedPrice != null
              ? Number(outreach.quotedPrice)
              : null),
        outreach: outreach ?? null,
      });
    }
  }

  const totalMs = performance.now() - t0;
  console.info(
    `[rfq-vendors] rfq=${id} rfq=${rfqMs.toFixed(0)}ms match=${matchMs.toFixed(0)}ms total=${totalMs.toFixed(0)}ms`
  );
  return withServerTiming(
    { ...result, matches },
    {
      rfq: rfqMs,
      match: matchMs,
      outreach: outreachMs,
      total: totalMs,
      cached: vendorMatchCached ? 1 : 0,
    }
  );
}
