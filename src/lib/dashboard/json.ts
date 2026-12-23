import type { DashboardPageData } from "@/lib/dashboard/types";

function toIsoString(value: Date | string): string {
  return typeof value === "string" ? value : value.toISOString();
}

function optionalIsoString(value: Date | string | null): string | null {
  if (value == null) return null;
  return toIsoString(value);
}

/** Raw loader row shapes after `unstable_cache` JSON revival (dates as strings). */
export type DashboardPageDataSerializable = Omit<
  DashboardPageData,
  "now" | "monthStart" | "recentQuotes" | "assistQuotes" | "pipelineQuotes"
> & {
  now: Date | string;
  monthStart: Date | string;
  recentQuotes: Array<
    Omit<DashboardPageData["recentQuotes"][number], "updatedAt"> & {
      updatedAt: Date | string;
    }
  >;
  assistQuotes: Array<
    Omit<DashboardPageData["assistQuotes"][number], "updatedAt" | "lastBuyerReplyAt"> & {
      updatedAt: Date | string;
      lastBuyerReplyAt: Date | string | null;
    }
  >;
  pipelineQuotes: Array<
    Omit<DashboardPageData["pipelineQuotes"][number], "updatedAt"> & {
      updatedAt: Date | string;
    }
  >;
};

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
  data: DashboardPageDataSerializable
): DashboardPageDataJson {
  return {
    ...data,
    now: toIsoString(data.now),
    monthStart: toIsoString(data.monthStart),
    recentQuotes: data.recentQuotes.map((q) => ({
      ...q,
      updatedAt: toIsoString(q.updatedAt),
    })),
    assistQuotes: data.assistQuotes.map((q) => ({
      ...q,
      updatedAt: toIsoString(q.updatedAt),
      lastBuyerReplyAt: optionalIsoString(q.lastBuyerReplyAt),
    })),
    pipelineQuotes: data.pipelineQuotes.map((q) => ({
      ...q,
      updatedAt: toIsoString(q.updatedAt),
    })),
  };
}

/** Simulates `unstable_cache` persist + reload (JSON-only payload safe on warm hits). */
export function dashboardPageDataAfterCacheRoundTrip(
  raw: DashboardPageData
): DashboardPageDataJson {
  const serialized = serializeDashboardPageData(raw);
  return JSON.parse(JSON.stringify(serialized)) as DashboardPageDataJson;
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