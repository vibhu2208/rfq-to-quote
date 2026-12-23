import type { DashboardPageData } from "@/lib/dashboard/types";

/** Wire format for GET /api/dashboard (dates as ISO strings). */
export type DashboardPageDataJson = Omit<
  DashboardPageData,
  "now" | "monthStart" | "recentQuotes" | "assistQuotes" | "pipelineQuotes"
> & {
  now: string;
  monthStart: string;
  recentQuotes: Array<
    Omit<DashboardPageData["recentQuotes"][number], "updatedAt"> & {
      updatedAt: string;
    }
  >;
  assistQuotes: Array<
    Omit<DashboardPageData["assistQuotes"][number], "updatedAt" | "lastBuyerReplyAt"> & {
      updatedAt: string;
      lastBuyerReplyAt: string | null;
    }
  >;
  pipelineQuotes: Array<
    Omit<DashboardPageData["pipelineQuotes"][number], "updatedAt"> & {
      updatedAt: string;
    }
  >;
};

export function serializeDashboardPageData(
  data: DashboardPageData
): DashboardPageDataJson {
  return {
    ...data,
    now: data.now.toISOString(),
    monthStart: data.monthStart.toISOString(),
    recentQuotes: data.recentQuotes.map((q) => ({
      ...q,
      updatedAt: q.updatedAt.toISOString(),
    })),
    assistQuotes: data.assistQuotes.map((q) => ({
      ...q,
      updatedAt: q.updatedAt.toISOString(),
      lastBuyerReplyAt: q.lastBuyerReplyAt
        ? q.lastBuyerReplyAt.toISOString()
        : null,
    })),
    pipelineQuotes: data.pipelineQuotes.map((q) => ({
      ...q,
      updatedAt: q.updatedAt.toISOString(),
    })),
  };
}

export function parseDashboardPageDataJson(
  json: DashboardPageDataJson
): DashboardPageData {
  return {
    ...json,
    now: new Date(json.now),
    monthStart: new Date(json.monthStart),
    recentQuotes: json.recentQuotes.map((q) => ({
      ...q,
      updatedAt: new Date(q.updatedAt),
    })),
    assistQuotes: json.assistQuotes.map((q) => ({
      ...q,
      updatedAt: new Date(q.updatedAt),
      lastBuyerReplyAt: q.lastBuyerReplyAt
        ? new Date(q.lastBuyerReplyAt)
        : null,
    })),
    pipelineQuotes: json.pipelineQuotes.map((q) => ({
      ...q,
      updatedAt: new Date(q.updatedAt),
    })),
  };
}