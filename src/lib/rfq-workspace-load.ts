import { prisma } from "@/lib/prisma";
import { extractRfqItems } from "@/lib/rfq-items";

/** Fields needed for workspace catalog match + convert snapshot (excludes bulky rawText when specs suffice). */
export const RFQ_WORKSPACE_MATCH_SELECT = {
  id: true,
  updatedAt: true,
  parsedCategory: true,
  parsedSpecs: true,
  subject: true,
  convertSuggestionSnapshot: true,
} as const;

/** When parsed specs already yield requirements, skip transferring raw email body from Ireland. */
export function workspaceMatchNeedsRawText(parsedSpecs: unknown): boolean {
  return extractRfqItems(parsedSpecs).length === 0;
}

/** One round trip when parsedSpecs has items; optional second only when match would need rawText. */
export async function loadRfqForWorkspaceMatch(rfqId: string) {
  const row = await prisma.rfq.findUnique({
    where: { id: rfqId },
    select: RFQ_WORKSPACE_MATCH_SELECT,
  });
  if (!row) return null;
  if (!workspaceMatchNeedsRawText(row.parsedSpecs)) {
    return { ...row, rawText: "" as string };
  }
  const rawRow = await prisma.rfq.findUnique({
    where: { id: rfqId },
    select: { rawText: true },
  });
  return { ...row, rawText: rawRow?.rawText ?? "" };
}