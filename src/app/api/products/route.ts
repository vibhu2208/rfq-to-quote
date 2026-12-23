import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { decimalToNumber } from "@/lib/quotes";
import { catalogSellPrice } from "@/lib/product-price";
import { getDefaultOrgContext } from "@/lib/accounting/context";
import { syncProductToInventory } from "@/lib/accounting/inventory";
import { invalidateActiveCatalogCache } from "@/lib/active-catalog";
import {
  isWeakCatalogMatch,
  rankProductsByQuery,
  scoreProductSearchHit,
  searchTokens,
} from "@/lib/product-search";
import {
  productCreateBodySchema,
  productCreateGstFields,
  productMrpForStorage,
} from "@/lib/product-write-fields";
import { productCatalogListSelect } from "@/lib/products-list-api";
import { clampOneBasedListPage } from "@/lib/products-list-url";
import { prismaIlikeContains } from "@/lib/prisma-like";

function emptyToNull(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

type ProductSerializeInput = {
  id: string;
  code: string;
  name: string;
  description?: string;
  unit: string;
  productType?: string;
  sourceProductId?: string | null;
  category?: string | null;
  subCategory?: string | null;
  brand?: string | null;
  hsnCode?: string | null;
  gstTaxName?: string | null;
  modelNo?: string | null;
  partNo?: string | null;
  basePrice?: unknown;
  offerPrice: unknown;
  lastPrice?: unknown;
  lastPricedAt?: Date | null;
  taxRate: unknown;
  taxCategory: string;
  mrp?: unknown;
  openingStock?: unknown;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

function serializeProduct(p: ProductSerializeInput) {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description ?? "",
    unit: p.unit,
    productType: p.productType,
    sourceProductId: p.sourceProductId ?? null,
    category: p.category ?? null,
    subCategory: p.subCategory ?? null,
    brand: p.brand ?? null,
    hsnCode: p.hsnCode ?? null,
    gstTaxName: p.gstTaxName ?? null,
    modelNo: p.modelNo ?? null,
    partNo: p.partNo ?? null,
    taxCategory: p.taxCategory,
    active: p.active,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    basePrice: p.basePrice == null ? 0 : decimalToNumber(p.basePrice),
    offerPrice: decimalToNumber(p.offerPrice),
    lastPrice: p.lastPrice == null ? null : decimalToNumber(p.lastPrice),
    lastPricedAt: p.lastPricedAt ?? null,
    taxRate: decimalToNumber(p.taxRate),
    mrp: p.mrp == null ? null : decimalToNumber(p.mrp),
    sellPrice: catalogSellPrice(p),
    openingStock: p.openingStock == null ? 0 : decimalToNumber(p.openingStock),
  };
}

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

function parsePositiveInt(value: string | null, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.floor(n);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const activeParam = searchParams.get("active");
  const withMeta = searchParams.get("withMeta") === "1";
  const pageParam = searchParams.get("page");
  const paged = pageParam != null && pageParam !== "";
  const requestedPage = paged ? parsePositiveInt(pageParam, 1) : 1;
  const pageSize = Math.min(
    parsePositiveInt(searchParams.get("pageSize"), DEFAULT_PAGE_SIZE),
    MAX_PAGE_SIZE
  );
  // Catalog list uses page/pageSize; pickers keep take-based autocomplete.
  const take = Math.min(Number(searchParams.get("take") || 100), 2000);
  const tokens = searchTokens(q);

  const tokenOr = (token: string) => ({
    OR: [
      { code: prismaIlikeContains(token) },
      { sourceProductId: prismaIlikeContains(token) },
      { name: prismaIlikeContains(token) },
      { description: prismaIlikeContains(token) },
      { category: prismaIlikeContains(token) },
      { brand: prismaIlikeContains(token) },
      { modelNo: prismaIlikeContains(token) },
      { hsnCode: prismaIlikeContains(token) },
    ],
  });

  // Multi-word queries: every token must match somewhere on code/name/description
  // (so "dell 16gb" finds "Dell Latitude 16GB RAM", not only contiguous substrings).
  const tokenFilters = tokens.length > 0 ? tokens.map(tokenOr) : [];

  const activeWhere =
    activeParam === "true" ? { active: true } : activeParam === "false" ? { active: false } : {};
  const where = {
    AND: [activeWhere, ...tokenFilters],
  };
  const productSelect = {
    id: true,
    code: true,
    name: true,
    description: true,
    unit: true,
    productType: true,
    sourceProductId: true,
    category: true,
    subCategory: true,
    brand: true,
    hsnCode: true,
    gstTaxName: true,
    modelNo: true,
    partNo: true,
    taxCategory: true,
    basePrice: true,
    offerPrice: true,
    lastPrice: true,
    lastPricedAt: true,
    taxRate: true,
    mrp: true,
    openingStock: true,
    active: true,
    createdAt: true,
    updatedAt: true,
  } as const;
  const orderBy = [{ active: "desc" as const }, { name: "asc" as const }];

  // Server-side paging for the catalog table — no full-catalog take=2000.
  if (paged) {
    const [session, total] = await Promise.all([
      requireSession(),
      prisma.product.count({ where }),
    ]);
    if (session.error) return session.error;
    const page = clampOneBasedListPage(requestedPage, total, pageSize);
    const skip = (page - 1) * pageSize;
    const products = await prisma.product.findMany({
      where,
      select: productCatalogListSelect,
      orderBy,
      skip,
      take: pageSize,
    });

    return NextResponse.json({
      items: products.map(serializeProduct),
      total,
      page,
      pageSize,
    });
  }

  const { error } = await requireSession();
  if (error) return error;

  // Pull a wider pool when searching so relevance ranking can surface the best name hits
  // instead of the first N alphabetically.
  const fetchTake = q ? Math.min(Math.max(take * 5, 50), 2000) : take;

  const products = await prisma.product.findMany({
    where,
    select: productSelect,
    orderBy,
    take: fetchTake,
  });

  let ranked = q ? rankProductsByQuery(products, q).slice(0, take) : products;
  let bestScore = 0;
  if (q && ranked[0]) {
    bestScore = scoreProductSearchHit(ranked[0], q, tokens);
  }

  // AND token filter can miss useful rows; fall back to OR so the UI can show
  // weak suggestions instead of an empty list.
  if (q && ranked.length === 0 && tokens.length > 0) {
    const loose = await prisma.product.findMany({
      where: {
        AND: [activeWhere, { OR: tokens.map(tokenOr) }],
      },
      select: productSelect,
      take: fetchTake,
    });
    ranked = rankProductsByQuery(loose, q).slice(0, take);
    bestScore = ranked[0] ? scoreProductSearchHit(ranked[0], q, tokens) : 0;
  }

  const serialized = ranked.map(serializeProduct);
  if (!withMeta) return NextResponse.json(serialized);

  return NextResponse.json({
    products: serialized,
    bestScore,
    weak: isWeakCatalogMatch(bestScore, serialized.length),
  });
}

export async function POST(req: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  const body = await req.json();
  const parsed = productCreateBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const ctx = await getDefaultOrgContext();
    const {
      openingQty,
      openingUnitCost,
      brand,
      hsnCode,
      modelNo,
      partNo,
      category,
      mrp,
      ...data
    } = parsed.data;

    const gst = productCreateGstFields(parsed.data);

    const product = await prisma.product.create({
      data: {
        ...data,
        taxRate: gst.taxRate,
        taxCategory: gst.taxCategory,
        mrp: productMrpForStorage(mrp),
        brand: emptyToNull(brand),
        hsnCode: emptyToNull(hsnCode),
        modelNo: emptyToNull(modelNo),
        partNo: emptyToNull(partNo),
        category: emptyToNull(category),
        organisationId: ctx.organisationId,
      },
    });

    await syncProductToInventory({
      productId: product.id,
      productType: product.productType,
      openingQty,
      unitCost: openingUnitCost ?? decimalToNumber(product.basePrice),
      warehouseId: ctx.warehouseId,
      gstRegistrationId: ctx.gstRegistrationId,
    });

    invalidateActiveCatalogCache();
    return NextResponse.json(serializeProduct(product), { status: 201 });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Failed to create product";
    if (message.includes("Unique constraint")) {
      return NextResponse.json({ error: "Product code already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
