import { parseTagsJson } from "@/lib/telemarketing/contact-update";

export type TagFacetOption = { tag: string; count: number };

/** Aggregate tag counts across contacts (one increment per contact per distinct tag). */
export function aggregateTelemarketingTagFacets(
  rows: Array<{ tags: unknown }>
): TagFacetOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const tag of parseTagsJson(row.tags)) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => ({ tag, count }));
}

/** List query params for facet aggregation (drop pagination, sort, and active tag filter). */
export function telemarketingTagFacetSearchParams(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete("tag");
  next.delete("skip");
  next.delete("take");
  next.delete("sort");
  next.delete("sortBy");
  next.delete("primaryContactId");
  return next;
}