export type ServerTimingPart =
  | number
  | {
      dur: number;
      desc?: string;
    };

export type ServerTimingParts = Record<string, ServerTimingPart>;

function formatServerTimingPart(name: string, part: ServerTimingPart): string {
  if (typeof part === "number") {
    return `${name};dur=${Math.round(part)}`;
  }
  const desc =
    part.desc != null && part.desc !== ""
      ? `;desc="${part.desc.replace(/"/g, "")}"`
      : "";
  return `${name};dur=${Math.round(part.dur)}${desc}`;
}

export function serverTimingHeader(parts: ServerTimingParts): string {
  return Object.entries(parts)
    .map(([name, part]) => formatServerTimingPart(name, part))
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