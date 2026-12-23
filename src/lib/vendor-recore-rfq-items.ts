import {
  reconcileHeuristicParseSummary,
  resolveRfqWorkspaceRequirementsForDisplay,
} from "@/lib/rfq-requested-products-display";
import { extractRfqItems, type RfqRequirementItem } from "@/lib/rfq-items";
import { pickOutreachCategory } from "@/lib/vendor-match";
import { isUncategorizedCategory } from "@/lib/categories";

export function resolveVendorRecoreRfqItems(input: {
  parsedSpecs: unknown;
  rawText: string;
  workspaceRequirements?: RfqRequirementItem[];
  itemMatchRequirements?: RfqRequirementItem[];
}): RfqRequirementItem[] {
  return resolveRfqWorkspaceRequirementsForDisplay({
    workspaceRequirements: input.workspaceRequirements || [],
    itemMatchRequirements: input.itemMatchRequirements || [],
    parsedSpecs: input.parsedSpecs,
    rawText: input.rawText,
  });
}

export function outreachCategoryForRfq(input: {
  items: RfqRequirementItem[];
  vendorCategories: Array<{
    category: string;
    subcategory: string;
    keywords?: unknown;
  }>;
  rfqCategory?: string | null;
  parsedSpecs: unknown;
  rawText: string;
}): string {
  const items =
    input.items.length > 0
      ? input.items
      : extractRfqItems(input.parsedSpecs, input.rawText);

  if (items.length > 0) {
    const outreachCategory = pickOutreachCategory({
      items,
      vendorCategories: input.vendorCategories,
      rfqCategory: null,
    });
    if (
      !isUncategorizedCategory(outreachCategory) &&
      outreachCategory &&
      outreachCategory.toLowerCase() !== "general"
    ) {
      return outreachCategory;
    }

    const categories = items
      .map((item) => item.category?.trim())
      .filter((value): value is string => Boolean(value));
    const unique = [...new Set(categories.map((value) => value.toLowerCase()))];
    if (unique.length === 1) return categories[0]!;
    if (unique.length > 1) return "General";

    return outreachCategory || "General";
  }

  const rfqCategory = input.rfqCategory?.trim() || "";
  if (
    rfqCategory &&
    !isUncategorizedCategory(rfqCategory) &&
    input.vendorCategories.some(
      (row) => row.category.toLowerCase() === rfqCategory.toLowerCase()
    )
  ) {
    return rfqCategory;
  }

  return "General";
}

export function outreachParsedSummary(
  parsedSpecs: unknown,
  displayedLineCount: number
): string | undefined {
  const meta = (parsedSpecs as { _meta?: { summary?: string } } | null)?._meta;
  const summary = reconcileHeuristicParseSummary(
    meta?.summary,
    displayedLineCount
  );
  return summary?.trim() || undefined;
}