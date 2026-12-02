import { serverTimingHeader, type ServerTimingParts } from "@/lib/server-timing";

export type QuotePatchTiming = {
  dbMs: number;
  totalMs: number;
  /** Number of database round-trips (SQL statements) on the save path. */
  rt: number;
  steps: Record<string, number>;
};

export function createQuotePatchTimer() {
  const started = performance.now();
  let dbAccum = 0;
  let dbOpen: number | null = null;
  let rt = 0;
  const steps: Record<string, number> = {};

  return {
    mark(step: string) {
      steps[step] = Math.round(performance.now() - started);
    },
    startDb() {
      dbOpen = performance.now();
    },
    endDb() {
      if (dbOpen != null) {
        dbAccum += performance.now() - dbOpen;
        dbOpen = null;
      }
    },
    addRt(count = 1) {
      rt += count;
    },
    finish(): QuotePatchTiming {
      if (dbOpen != null) {
        dbAccum += performance.now() - dbOpen;
        dbOpen = null;
      }
      return {
        dbMs: Math.round(dbAccum),
        totalMs: Math.round(performance.now() - started),
        rt,
        steps,
      };
    },
  };
}

export function logQuotePatch(quoteId: string, timing: QuotePatchTiming) {
  const stepParts = Object.entries(timing.steps)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, ms]) => `${k}=${ms}`)
    .join(" ");
  console.info(
    `[quote-patch] quote=${quoteId} db=${timing.dbMs}ms rt=${timing.rt} total=${timing.totalMs}ms${stepParts ? ` ${stepParts}` : ""}`
  );
}

export function quotePatchServerTiming(timing: QuotePatchTiming): ServerTimingParts {
  return {
    db: timing.dbMs,
    rt: timing.rt,
    total: timing.totalMs,
  };
}

export function attachQuotePatchTiming(
  response: Response,
  timing: QuotePatchTiming
): Response {
  const headers = new Headers(response.headers);
  headers.set("Server-Timing", serverTimingHeader(quotePatchServerTiming(timing)));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function scheduleQuotePatchRevalidation(
  revalidate: () => void,
  invalidateList: () => void
) {
  queueMicrotask(() => {
    try {
      revalidate();
      invalidateList();
    } catch {
      // Best-effort; hot path must not block on cache tags.
    }
  });
}