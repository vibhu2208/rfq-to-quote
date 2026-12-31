import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { andWhere, leadScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import {
  buildLeadWhere,
  parseLeadFiltersFromSearchParams,
} from "@/lib/leads/filters";
import { LEAD_CHANNEL_LABELS, LEAD_STAGE_LABELS } from "@/lib/leads/constants";
import {
  csvEscape,
  formatLeadExportCreatedAt,
  formatLeadExportPriority,
  formatLeadExportQuote,
} from "@/lib/leads/export-format";

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const filters = parseLeadFiltersFromSearchParams(
    searchParams,
    session?.user?.id
  );
  if (!scope.canViewAllLeads) {
    filters.assignedToUserId = "me";
    filters.mineUserId = scope.userId;
  }
  const where = andWhere(buildLeadWhere(filters), leadScopeWhere(scope));

  const items = await prisma.rfq.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 5000,
    include: {
      assignedTo: { select: { name: true, email: true } },
      quotes: {
        select: { quoteNumber: true, grandTotal: true, status: true },
        take: 1,
        orderBy: { createdAt: "desc" },
      },
    },
  });

  const header = [
    "Lead ID",
    "Source",
    "Company",
    "Contact",
    "Phone",
    "Email",
    "Category",
    "Requirement",
    "Stage",
    "Priority",
    "Assigned To",
    "Expected Value",
    "Expected Closure",
    "Quote",
    "Created At",
  ];

  const lines = [
    header.join(","),
    ...items.map((r) =>
      [
        r.leadNumber,
        LEAD_CHANNEL_LABELS[r.channel] || r.channel,
        r.customerCompany,
        r.customerName,
        r.customerPhone,
        r.customerEmail,
        r.category || r.parsedCategory || "",
        r.subject || r.rawText.slice(0, 120),
        LEAD_STAGE_LABELS[r.leadStage],
        formatLeadExportPriority(r.priority),
        r.assignedTo?.name || r.assignedTo?.email || "",
        r.expectedValue?.toString() || "",
        r.expectedClosureAt?.toISOString().slice(0, 10) || "",
        r.quotes[0]
          ? formatLeadExportQuote({
              quoteNumber: r.quotes[0].quoteNumber,
              status: r.quotes[0].status,
            })
          : "",
        formatLeadExportCreatedAt(r.createdAt),
      ]
        .map(csvEscape)
        .join(",")
    ),
  ];

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leads-export.csv"`,
    },
  });
}
