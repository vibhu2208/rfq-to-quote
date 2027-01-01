import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { andWhere, telemarketingScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import {
  buildTelemarketingListWhere,
  mergeTelemarketingTextSearch,
} from "@/lib/telemarketing/list-query";
import {
  aggregateTelemarketingDistrictFacets,
  telemarketingTagFacetSearchParams,
} from "@/lib/telemarketing/tag-facets";

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const facetParams = telemarketingTagFacetSearchParams(new URL(req.url).searchParams);
  let where = andWhere(
    buildTelemarketingListWhere(facetParams),
    telemarketingScopeWhere(scope)
  );
  const q = facetParams.get("q")?.trim();
  if (q) {
    where = mergeTelemarketingTextSearch(where, q);
  }

  const rows = await prisma.telemarketingContact.findMany({
    where,
    select: { tags: true },
  });

  return NextResponse.json({
    districts: aggregateTelemarketingDistrictFacets(rows),
  });
}