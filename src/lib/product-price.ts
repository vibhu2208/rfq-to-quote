import type { Prisma } from "@prisma/client";
import { preTaxUnitPrice } from "@/lib/quote-discount";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/decimal-to-number";
import {
  catalogBaseCost,
  catalogSellPrice,
  resolveQuoteUnitPrice,
} from "@/lib/product-price-calc";

export { catalogBaseCost, catalogSellPrice, resolveQuoteUnitPrice };

export type ProductQuotedPriceHistoryItem = {
  quoteId: string;
  quoteNumber: string;
  clientName: string;
  unitPrice: number;
  quotedAt: string;
  status: string;
};

function preTaxLinePrice(line: {
  unitPrice: Parameters<typeof decimalToNumber>[0];
  taxRate: Parameters<typeof decimalToNumber>[0];
  taxInclusive: boolean;
  quote: { withGst: boolean };
}) {
  return preTaxUnitPrice(
    {
      unitPrice: decimalToNumber(line.unitPrice),
      taxRate: decimalToNumber(line.taxRate),
      taxInclusive: line.taxInclusive,
    },
    line.quote.withGst
  );
}

export async function recordProductLastPrice(productId: string, price: number) {
  if (!Number.isFinite(price) || price < 0) {
    throw new Error("Price must be a number 0 or greater");
  }

  const rounded = Math.round(price * 100) / 100;
  const product = await prisma.product.update({
    where: { id: productId },
    data: {
      lastPrice: rounded,
      lastPricedAt: new Date(),
      offerPrice: rounded,
    },
  });

  return {
    id: product.id,
    lastPrice: decimalToNumber(product.lastPrice),
    lastPricedAt: product.lastPricedAt,
    offerPrice: decimalToNumber(product.offerPrice),
  };
}

/** Recent sell prices for a catalog product from past quotes (newest first). */
export async function getProductPriceHistory(
  productId: string,
  limit = 4,
  quoteWhere?: Prisma.QuoteWhereInput
): Promise<{
  productId: string;
  code: string;
  name: string;
  lastPrice: number | null;
  lastPricedAt: string | null;
  offerPrice: number;
  history: ProductQuotedPriceHistoryItem[];
}> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      code: true,
      name: true,
      lastPrice: true,
      lastPricedAt: true,
      offerPrice: true,
    },
  });
  if (!product) {
    throw new Error("Product not found");
  }

  const lines = await prisma.quoteLineItem.findMany({
    where: {
      productId,
      unitPrice: { gt: 0 },
      ...(quoteWhere && Object.keys(quoteWhere).length > 0
        ? { quote: { is: quoteWhere } }
        : {}),
    },
    orderBy: [{ quote: { updatedAt: "desc" } }, { sortOrder: "asc" }],
    take: 40,
    select: {
      unitPrice: true,
      taxRate: true,
      taxInclusive: true,
      quote: {
        select: {
          withGst: true,
          id: true,
          quoteNumber: true,
          buyerCompany: true,
          buyerName: true,
          status: true,
          updatedAt: true,
          createdAt: true,
        },
      },
    },
  });

  const history: ProductQuotedPriceHistoryItem[] = [];
  const seenQuotes = new Set<string>();
  for (const line of lines) {
    if (seenQuotes.has(line.quote.id)) continue;
    seenQuotes.add(line.quote.id);
    const clientName =
      line.quote.buyerCompany.trim() ||
      line.quote.buyerName.trim() ||
      "Unknown client";
    history.push({
      quoteId: line.quote.id,
      quoteNumber: line.quote.quoteNumber,
      clientName,
      unitPrice: preTaxLinePrice(line),
      quotedAt: (line.quote.updatedAt || line.quote.createdAt).toISOString(),
      status: line.quote.status,
    });
    if (history.length >= limit) break;
  }

  return {
    productId: product.id,
    code: product.code,
    name: product.name,
    lastPrice: decimalToNumber(product.lastPrice) || null,
    lastPricedAt: product.lastPricedAt?.toISOString() || null,
    offerPrice: decimalToNumber(product.offerPrice),
    history,
  };
}

export type ProductPriceContextVendorRow = {
  vendorId: string;
  vendorName: string;
  note?: string;
  unitPrice: number;
  at: string;
};

export type ProductPriceContextClientRow = {
  quoteId: string;
  quoteNumber: string;
  clientName: string;
  unitPrice: number;
  quotedAt: string;
};

export type ProductPriceContext = {
  productId: string;
  vendors: ProductPriceContextVendorRow[];
  clients: ProductPriceContextClientRow[];
};

export function buildClientPriceContextRows(
  lines: Array<{
    quoteId: string;
    quoteNumber: string;
    clientName: string;
    unitPrice: number;
    quotedAt: string;
  }>,
  limit: number
): ProductPriceContextClientRow[] {
  const out: ProductPriceContextClientRow[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    if (!(line.unitPrice > 0)) continue;
    if (seen.has(line.quoteId)) continue;
    seen.add(line.quoteId);
    out.push({
      quoteId: line.quoteId,
      quoteNumber: line.quoteNumber,
      clientName: line.clientName.trim() || "Unknown client",
      unitPrice: line.unitPrice,
      quotedAt: line.quotedAt,
    });
    if (out.length >= limit) break;
  }
  return out;
}

function normalizeVendorNameKey(vendorName: string): string {
  return (vendorName.trim() || "unknown vendor").toLowerCase();
}

export function buildVendorPriceContextRowsFromQuoteCosts(
  lines: Array<{
    quoteId: string;
    vendorName: string;
    unitPrice: number;
    at: string;
  }>,
  limit: number
): ProductPriceContextVendorRow[] {
  const out: ProductPriceContextVendorRow[] = [];
  const seenVendorNames = new Set<string>();
  for (const line of lines) {
    if (!(line.unitPrice > 0)) continue;
    const nameKey = normalizeVendorNameKey(line.vendorName);
    if (seenVendorNames.has(nameKey)) continue;
    seenVendorNames.add(nameKey);
    out.push({
      vendorId: `quote:${line.quoteId}`,
      vendorName: line.vendorName.trim() || "Unknown vendor",
      unitPrice: line.unitPrice,
      at: line.at,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function getProductPriceContext(
  productId: string,
  limit = 5
): Promise<ProductPriceContext> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, code: true, name: true, sourceProductId: true },
  });
  if (!product) throw new Error("Product not found");

  const capped = Math.min(Math.max(1, Math.floor(limit) || 5), 20);

  const sellLines = await prisma.quoteLineItem.findMany({
    where: { productId, unitPrice: { gt: 0 } },
    orderBy: [{ quote: { updatedAt: "desc" } }, { sortOrder: "asc" }],
    take: 40,
    select: {
      unitPrice: true,
      taxRate: true,
      taxInclusive: true,
      quote: {
        select: {
          withGst: true,
          id: true,
          quoteNumber: true,
          buyerCompany: true,
          buyerName: true,
          updatedAt: true,
          createdAt: true,
        },
      },
    },
  });

  const clients = buildClientPriceContextRows(
    sellLines.map((line) => ({
      quoteId: line.quote.id,
      quoteNumber: line.quote.quoteNumber,
      clientName:
        line.quote.buyerCompany.trim() ||
        line.quote.buyerName.trim() ||
        "Unknown client",
      unitPrice: preTaxLinePrice(line),
      quotedAt: (line.quote.updatedAt || line.quote.createdAt).toISOString(),
    })),
    capped
  );

  const costLines = await prisma.quoteLineItem.findMany({
    where: { productId, costPrice: { gt: 0 } },
    orderBy: [{ quote: { updatedAt: "desc" } }, { sortOrder: "asc" }],
    take: 40,
    select: {
      costPrice: true,
      costVendorName: true,
      quote: {
        select: { id: true, updatedAt: true, createdAt: true },
      },
    },
  });

  const vendors = buildVendorPriceContextRowsFromQuoteCosts(
    costLines.map((line) => ({
      quoteId: line.quote.id,
      vendorName: line.costVendorName,
      unitPrice: decimalToNumber(line.costPrice),
      at: (line.quote.updatedAt || line.quote.createdAt).toISOString(),
    })),
    capped
  );

  if (vendors.length < capped) {
    const { normalizeProductKey, isSpecificProductKey } = await import(
      "@/lib/product-key"
    );
    const key = normalizeProductKey({
      subject: product.name,
      parsedSpecs: { description: product.name, code: product.code },
    });
    const keys = [key, product.code, product.sourceProductId || ""]
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k && isSpecificProductKey(k));

    if (keys.length > 0) {
      const history = await prisma.vendorProductHistory.findMany({
        where: { productKey: { in: keys } },
        orderBy: { lastQuotedAt: "desc" },
        take: capped * 2,
        select: {
          vendorId: true,
          lastPrice: true,
          lastQuotedAt: true,
          productKey: true,
          vendor: { select: { id: true, name: true } },
        },
      });
      const seenVendorNames = new Set(
        vendors.map((v) => normalizeVendorNameKey(v.vendorName))
      );
      for (const row of history) {
        if (vendors.length >= capped) break;
        const vendorName = row.vendor.name.trim() || "Unknown vendor";
        const nameKey = normalizeVendorNameKey(vendorName);
        if (seenVendorNames.has(nameKey)) continue;
        const price = decimalToNumber(row.lastPrice);
        if (!(price > 0)) continue;
        seenVendorNames.add(nameKey);
        vendors.push({
          vendorId: row.vendorId,
          vendorName,
          note: row.productKey,
          unitPrice: price,
          at: row.lastQuotedAt.toISOString(),
        });
      }
    }
  }

  return { productId: product.id, vendors, clients };
}
