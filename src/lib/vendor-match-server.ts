import "server-only";

import {
  canonicalizeProductCategory,
  inferProductCategoryFromText,
  isUncategorizedCategory,
  relatedProductCategories,
} from "@/lib/categories";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/decimal-to-number";
import { extractKeywords, tokenize } from "@/lib/product-match";
import { isSpecificProductKey, normalizeProductKey } from "@/lib/product-key";
import { extractRfqItems, type RfqRequirementItem } from "@/lib/rfq-items";
import {
  isLedgerExpenseVendorName,
  itemKeywords,
  productKeyForLine,
  resolveLineCategory,
  scoreVendorCategoryForItem,
  vendorMatchWhere,
  vendorExplicitKeywords,
  isStrongVendorKeyword,
  type VendorContactMatch,
  type VendorLineQuote,
  type CategoryScore,
  type VendorMatch,
  type VendorMatchInput,
} from "@/lib/vendor-match";


function contactsForMatchedCategory(
  vendor: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    whatsappId: string | null;
    contacts: Array<{
      id: string;
      name: string;
      email: string;
      phone: string;
      role: string;
      isPrimary: boolean;
      vendorCategoryId: string | null;
    }>;
  },
  vendorCategoryId: string
): VendorContactMatch[] {
  const scoped = vendor.contacts.filter(
    (contact) => contact.vendorCategoryId === vendorCategoryId
  );
  const general = vendor.contacts.filter((contact) => !contact.vendorCategoryId);
  const preferred = scoped.length > 0 ? scoped : general.length > 0 ? general : vendor.contacts;

  const mapped =
    preferred.length > 0
      ? preferred.map((contact) => ({
          id: contact.id,
          name: contact.name || "",
          email: contact.email || "",
          phone: contact.phone || "",
          role: contact.role || "",
          isPrimary: contact.isPrimary,
          vendorCategoryId: contact.vendorCategoryId,
        }))
      : [];

  const vendorWa = (vendor.whatsappId || vendor.phone || "").trim();
  const hasPhone = mapped.some((contact) => Boolean(contact.phone));
  if (vendorWa && !hasPhone) {
    mapped.push({
      id: `vendor-${vendor.id}-wa`,
      name: vendor.name,
      email: vendor.email || "",
      phone: vendorWa,
      role: "WhatsApp",
      isPrimary: mapped.length === 0,
      vendorCategoryId: null,
    });
  } else if (mapped.length === 0 && (vendor.email || vendorWa)) {
    mapped.push({
      id: `vendor-${vendor.id}`,
      name: vendor.name,
      email: vendor.email || "",
      phone: vendorWa,
      role: "",
      isPrimary: true,
      vendorCategoryId: null,
    });
  }
  return mapped;
}

/**
 * Finds vendors with exact category filtering plus strict keyword overlap.
 * Multi-product RFQs are matched per requirement line, then vendors are
 * ranked by how many lines they cover and how strong each line match is.
 */
export async function matchVendorsToRfq(
  input: VendorMatchInput,
  limit = 20
): Promise<{ productKey: string; keywords: string[]; matches: VendorMatch[] }> {
  const items = extractRfqItems(input.parsedSpecs, input.rawText);
  const resolvedRfqCategory = canonicalizeProductCategory(input.parsedCategory);
  const fallbackProductKey = normalizeProductKey({
    ...input,
    parsedCategory: resolvedRfqCategory || input.parsedCategory,
  });
  const globalKeywords = extractKeywords(input);

  const lines: Array<{
    item: RfqRequirementItem;
    keywords: string[];
    productKey: string;
    category: string | null;
  }> =
    items.length > 0
      ? items.map((item) => {
          const category = resolveLineCategory(item, resolvedRfqCategory);
          return {
            item,
            keywords: itemKeywords(
              { ...item, category: category || item.category },
              category || resolvedRfqCategory
            ),
            productKey: productKeyForLine(
              { ...item, category: category || item.category },
              category || resolvedRfqCategory
            ),
            category,
          };
        })
      : [
          {
            item: {
              lineNumber: 1,
              description: input.subject || "RFQ",
              quantity: 1,
              unit: "pcs",
              brand: null,
              category: resolvedRfqCategory,
            },
            keywords: globalKeywords,
            productKey: fallbackProductKey,
            category:
              resolvedRfqCategory ||
              inferProductCategoryFromText(
                [input.subject, input.rawText?.slice(0, 400)]
                  .filter(Boolean)
                  .join(" ")
              ),
          },
        ];

  const categoryFilters = [
    ...new Set(
      lines
        .flatMap((line) => relatedProductCategories(line.category))
        .filter(
          (category): category is string =>
            Boolean(category) && !isUncategorizedCategory(category)
        )
    ),
  ];
  // Include legacy / lowercase aliases so prefilter does not drop remappable rows.
  const categoryFilterValues = [
    ...new Set(
      categoryFilters.flatMap((category) => {
        const values = [
          category,
          category.toLowerCase(),
          category.toUpperCase(),
          ...relatedProductCategories(category),
        ];
        for (const [legacy, mapped] of Object.entries({
          "CCTV & Surveillance": "CCTV",
          "Computers & Laptops": "LAPTOP",
          "Monitors & Displays": "TFT",
          "Printers & Scanners": "PRINTER",
          "Networking & Cables": "NETWORKING",
          "UPS & Power": "UPS",
          "Memory (RAM)": "RAM",
          "Storage (HDD / SSD)": "HDD",
        })) {
          if (mapped === category || relatedProductCategories(mapped).includes(category)) {
            values.push(legacy);
          }
        }
        return values;
      })
    ),
  ];

  const productKeys = [...new Set(lines.map((line) => line.productKey))];
  const keywordHints = [
    ...new Set(
      lines
        .flatMap((line) => line.keywords)
        .map((keyword) => keyword.trim().toLowerCase())
        .filter(isStrongVendorKeyword)
    ),
  ].slice(0, 48);

  const looseCategoryValues = [
    "Misc",
    "misc",
    "Hardware",
    "ACCESSORIES",
    "Electronic Goods",
    "Electrical Goods",
    "General / Uncategorized",
  ];

  // Avoid OR'ing dozens of JSON array_contains predicates (very slow on
  // Postgres). Load category + loose-bucket vendors, then keyword-filter in JS.
  const vendorMatchSelect: Prisma.VendorSelect = {
    id: true,
    name: true,
    email: true,
    phone: true,
    whatsappId: true,
    preferredChannel: true,
    categories: {
      select: {
        id: true,
        category: true,
        subcategory: true,
        keywords: true,
        mapPriority: true,
        isPreferred: true,
      },
    },
    contacts: {
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isPrimary: true,
        vendorCategoryId: true,
      },
      orderBy: [{ isPrimary: "desc" as const }, { name: "asc" as const }],
    },
    productHistory: {
      where: { productKey: { in: productKeys } },
      orderBy: { lastQuotedAt: "desc" as const },
      select: {
        productKey: true,
        lastPrice: true,
        lastQuotedAt: true,
      },
    },
  };

  const vendors =
    categoryFilterValues.length === 0
      ? await prisma.vendor.findMany({
          where: vendorMatchWhere,
          select: vendorMatchSelect,
          orderBy: { name: "asc" },
        })
      : await (async () => {
          const [categoryVendors, looseVendors] = await Promise.all([
            prisma.vendor.findMany({
              where: {
                ...vendorMatchWhere,
                categories: {
                  some: { category: { in: categoryFilterValues } },
                },
              },
              select: vendorMatchSelect,
              orderBy: { name: "asc" },
            }),
            keywordHints.length > 0
              ? prisma.vendor.findMany({
                  where: {
                    ...vendorMatchWhere,
                    categories: {
                      some: { category: { in: looseCategoryValues } },
                    },
                  },
                  select: vendorMatchSelect,
                  orderBy: { name: "asc" },
                })
              : Promise.resolve([]),
          ]);

          const byId = new Map(categoryVendors.map((vendor) => [vendor.id, vendor]));
          const hintSet = new Set(keywordHints);
          for (const vendor of looseVendors) {
            if (byId.has(vendor.id)) continue;
            const hitsKeyword = vendor.categories.some((category) => {
              if (
                !looseCategoryValues.some(
                  (value) => value.toLowerCase() === category.category.toLowerCase()
                )
              ) {
                return false;
              }
              const words = vendorExplicitKeywords(category.keywords);
              return words.some((word) => hintSet.has(word));
            });
            if (hitsKeyword) byId.set(vendor.id, vendor);
          }
          return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
        })();

  type Acc = {
    vendor: VendorMatch["vendor"];
    bestCategory: CategoryScore;
    matchedLines: VendorLineQuote[];
    totalScore: number;
    lastQuotedAt: Date | null;
  };

  const byVendor = new Map<string, Acc>();
  const vendorCategoryCache = new Map<
    string,
    {
      id: string;
      category: string;
      subcategory: string;
      keywords: unknown;
      mapPriority: number;
      isPreferred: boolean;
      explicitKeywords: string[];
      labelTokens: string[];
      subcategoryTokens: string[];
    }
  >();

  for (const vendor of vendors) {
    for (const category of vendor.categories) {
      if (vendorCategoryCache.has(category.id)) continue;
      vendorCategoryCache.set(category.id, {
        id: category.id,
        category: category.category,
        subcategory: category.subcategory,
        keywords: category.keywords,
        mapPriority: category.mapPriority ?? 0,
        isPreferred: category.isPreferred ?? false,
        explicitKeywords: vendorExplicitKeywords(category.keywords),
        labelTokens: tokenize(`${category.category} ${category.subcategory}`),
        subcategoryTokens: tokenize(category.subcategory || ""),
      });
    }

    for (const line of lines) {
      let bestForLine: CategoryScore | undefined;
      const rfqKeywords =
        line.keywords.length > 0 ? line.keywords : globalKeywords;

      for (const category of vendor.categories) {
        const cached = vendorCategoryCache.get(category.id)!;
        const scored = scoreVendorCategoryForItem({
          vendorCategory: cached,
          itemCategory: line.category,
          rfqCategory: input.parsedCategory,
          rfqKeywords,
          precomputed: cached,
        });
        if (!scored) continue;
        if (!bestForLine || scored.score > bestForLine.score) {
          bestForLine = scored;
        }
      }

      if (!bestForLine) continue;

      // Only reuse last-quoted prices when the product key is specific
      // (e.g. printer-samsung-m2876nd). Broad keys like "printers" / "general"
      // must not invent a cost for a first-time SKU.
      const history =
        isSpecificProductKey(line.productKey)
          ? vendor.productHistory.find(
              (row) => row.productKey === line.productKey
            )
          : undefined;
      const unitPrice = history ? decimalToNumber(history.lastPrice) : null;
      const quantity = line.item.quantity || 1;
      const lineQuote: VendorLineQuote = {
        lineNumber: line.item.lineNumber,
        description: line.item.description,
        quantity,
        unit: line.item.unit,
        unitPrice,
        lineTotal: unitPrice != null ? unitPrice * quantity : null,
        productKey: line.productKey,
      };

      const existing = byVendor.get(vendor.id);
      if (!existing) {
        byVendor.set(vendor.id, {
          vendor: {
            id: vendor.id,
            name: vendor.name,
            phone: vendor.phone || "",
            email: vendor.email || "",
            whatsappId: vendor.whatsappId || "",
            preferredChannel: vendor.preferredChannel,
            contacts: contactsForMatchedCategory(vendor, bestForLine.vendorCategoryId),
          },
          bestCategory: bestForLine,
          matchedLines: [lineQuote],
          totalScore: bestForLine.score + 12, // coverage bonus per line
          lastQuotedAt: history?.lastQuotedAt ?? null,
        });
      } else {
        const already = existing.matchedLines.some(
          (m) => m.lineNumber === lineQuote.lineNumber
        );
        if (!already) {
          existing.matchedLines.push(lineQuote);
          existing.totalScore += bestForLine.score + 12;
        } else {
          existing.totalScore += Math.max(0, bestForLine.score - 5);
        }
        if (bestForLine.score > existing.bestCategory.score) {
          existing.bestCategory = bestForLine;
          existing.vendor.contacts = contactsForMatchedCategory(
            vendor,
            bestForLine.vendorCategoryId
          );
        }
        if (
          history?.lastQuotedAt &&
          (!existing.lastQuotedAt || history.lastQuotedAt > existing.lastQuotedAt)
        ) {
          existing.lastQuotedAt = history.lastQuotedAt;
        }
      }
    }
  }

  const matches: VendorMatch[] = [...byVendor.values()]
    .filter((entry) => !isLedgerExpenseVendorName(entry.vendor.name))
    .map((entry) => {
    const linesWithPrice = entry.matchedLines.filter((l) => l.unitPrice != null);
    const allPriced =
      entry.matchedLines.length > 0 &&
      linesWithPrice.length === entry.matchedLines.length;
    const estimatedTotal = allPriced
      ? linesWithPrice.reduce((sum, l) => sum + (l.lineTotal || 0), 0)
      : null;

    const primaryKey =
      entry.matchedLines.length === 1
        ? entry.matchedLines[0].productKey
        : fallbackProductKey;

    const singleLast =
      entry.matchedLines.length === 1 ? entry.matchedLines[0].unitPrice : null;

    const primaryLine = entry.matchedLines[0];
    const specLine = primaryLine
      ? lines.find((row) => row.item.lineNumber === primaryLine.lineNumber)
      : undefined;
    const displayCategory =
      (specLine
        ? resolveLineCategory(specLine.item, resolvedRfqCategory)
        : null) || entry.bestCategory.category;

    return {
      vendor: entry.vendor,
      category: displayCategory,
      subcategory: entry.bestCategory.subcategory,
      matchedKeywords: entry.bestCategory.matchedKeywords,
      score: entry.totalScore,
      productKey: primaryKey,
      // Never surface a partial sum as "last quoted".
      lastPrice: estimatedTotal ?? singleLast,
      lastQuotedAt: entry.lastQuotedAt?.toISOString() || null,
      matchedLines: entry.matchedLines.sort(
        (a, b) => a.lineNumber - b.lineNumber
      ),
      estimatedTotal,
    };
  });

  matches.sort((a, b) => {
    const coverage =
      b.matchedLines.length - a.matchedLines.length;
    if (coverage) return coverage;
    const historyDifference =
      Number(Boolean(b.lastQuotedAt)) - Number(Boolean(a.lastQuotedAt));
    return (
      historyDifference ||
      b.score - a.score ||
      a.vendor.name.localeCompare(b.vendor.name)
    );
  });

  return {
    productKey: fallbackProductKey,
    keywords: globalKeywords,
    matches: matches.slice(0, limit),
  };
}
