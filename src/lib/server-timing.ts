export type ServerTimingParts = Record<string, number>;

export function serverTimingHeader(parts: ServerTimingParts): string {
  return Object.entries(parts)
    .map(([name, ms]) => `${name};dur=${Math.round(ms)}`)
    .join(", ");
}

export function withServerTiming(
  json: unknown,
  parts: ServerTimingParts,
  init?: ResponseInit
): Response {
  const headers = new Headers(init?.headers);
  headers.set("Server-Timing", serverTimingHeader(parts));
  headers.set(
    "Cache-Control",
    headers.get("Cache-Control") ?? "no-store"
  );
  return Response.json(json, { ...init, headers });
}