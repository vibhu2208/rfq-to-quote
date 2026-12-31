import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { parseQuoteListFilters } from "@/lib/quote-list";
import { loadQuotesListPage } from "@/lib/quotes-list-page-data";

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = Object.fromEntries(new URL(req.url).searchParams);
  const filters = parseQuoteListFilters(params);
  const data = await loadQuotesListPage(scope, filters);
  return NextResponse.json(data);
}