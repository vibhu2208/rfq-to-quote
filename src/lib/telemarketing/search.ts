import { escapeLikePattern, ilikeSubstringPattern } from "@/lib/like-escape";

export { escapeLikePattern } from "@/lib/like-escape";

export function telemarketingSearchPattern(q: string): string {
  return ilikeSubstringPattern(q);
}