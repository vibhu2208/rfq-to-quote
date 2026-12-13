import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import {
  applyTelemarketingTextSearch,
  buildTelemarketingListWhere,
} from "@/lib/telemarketing/list-query";
import {
  aggregateTelemarketingTagFacets,
  telemarketingTagFacetSearchParams,
} from "@/lib/telemarketing/tag-facets";

export async function GET(req: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  const facetParams = telemarketingTagFacetSearchParams(new URL(req.url).searchParams);
  let where = buildTelemarketingListWhere(facetParams);
  const q = facetParams.get("q")?.trim();
  if (q) {
    where = await applyTelemarketingTextSearch(prisma, where, q);
  }

  const rows = await prisma.telemarketingContact.findMany({
    where,
    select: { tags: true },
  });

  const tags = aggregateTelemarketingTagFacets(rows);

  return NextResponse.json({ tags });
}