import { escapeLikePattern } from "@/lib/like-escape";

export function prismaIlikeContains(value: string) {
  return { contains: escapeLikePattern(value), mode: "insensitive" as const };
}

export function prismaIlikeStartsWith(value: string) {
  return { startsWith: escapeLikePattern(value), mode: "insensitive" as const };
}

/** Case-sensitive LIKE `contains` (still treats `%` / `_` as wildcards unless escaped). */
export function prismaLikeContains(value: string) {
  return { contains: escapeLikePattern(value) };
}