import { formatMoney } from "@/lib/accounting/money";
import { formatCategoryDisplayLabel } from "@/lib/categories";
import {
  formatProductGstDisplay,
  formatProductTypeDisplay,
  productListMrpValue,
  productListOfferValue,
  formatProductUnitListDisplay,
} from "@/lib/product-list-display";
import type { ProductMasterSeed } from "@/lib/master-data";

/** ERP-only product fields hidden from the default detail drawer. */
const HIDDEN_PRODUCT_FIELD_KEYS = new Set(["gender", "photopath"]);

export function shouldShowProductMasterField(key: string): boolean {
  return !HIDDEN_PRODUCT_FIELD_KEYS.has(key.replace(/[\s_]/g, "").toLowerCase());
}

function normalizeProductFieldKey(key: string): string {
  return key.replace(/[\s_]/g, "").toLowerCase();
}

function parseMasterMoney(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const text = String(raw).replace(/[₹,]/g, "").trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

export function formatProductMasterMoneyField(
  fieldKey: string,
  raw: unknown,
  opts?: { zeroAsEmpty?: boolean }
): string {
  const key = normalizeProductFieldKey(fieldKey);
  if (!["cost", "mrp", "lastprice", "offerprice"].includes(key)) return "";

  if (key === "mrp") {
    const mrp = productListMrpValue(parseMasterMoney(raw));
    return mrp != null ? formatMoney(mrp) : "";
  }
  if (key === "offerprice") {
    const offer = productListOfferValue(parseMasterMoney(raw));
    return offer != null ? formatMoney(offer) : "";
  }

  const amount = parseMasterMoney(raw);
  if (amount == null) return "";
  if (opts?.zeroAsEmpty !== false && amount <= 0) return "";
  return formatMoney(amount);
}

export function formatProductMasterFieldDisplay(
  fieldKey: string,
  raw: unknown,
  ctx?: Pick<
    ProductMasterSeed,
    | "gstTaxName"
    | "taxCategory"
    | "taxRate"
    | "productType"
    | "category"
    | "subCategory"
    | "unit"
  >
): string {
  const key = normalizeProductFieldKey(fieldKey);
  if (key === "unitname") {
    const fromRaw = raw != null && String(raw).trim() ? String(raw) : "";
    const fallback = String(ctx?.unit || "").trim();
    return formatProductUnitListDisplay(fromRaw || fallback);
  }
  if (key === "gsttaxname") {
    const fromRaw = raw != null && String(raw).trim() ? String(raw) : null;
    const gst = formatProductGstDisplay({
      gstTaxName: fromRaw ?? ctx?.gstTaxName,
      taxCategory: fromRaw ? null : ctx?.taxCategory,
      taxRate: ctx?.taxRate,
    });
    return gst === "—" ? "" : gst;
  }
  if (key === "producttypename") {
    const fromRaw = raw != null && String(raw).trim() ? String(raw) : null;
    return formatProductTypeDisplay(fromRaw ?? ctx?.productType);
  }
  if (key === "leadcatname" || key === "subcatname") {
    const fromRaw = raw != null && String(raw).trim() ? String(raw) : "";
    const fallback =
      key === "leadcatname"
        ? String(ctx?.category || "").trim()
        : String(ctx?.subCategory || "").trim();
    const text = fromRaw || fallback;
    return text ? formatCategoryDisplayLabel(text) : "";
  }
  return formatProductMasterMoneyField(fieldKey, raw);
}

export function prepareProductMasterDetailView(
  data: Record<string, unknown>,
  seed?: ProductMasterSeed
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...data };

  if (seed) {
    if (merged.LastPrice == null || merged.LastPrice === "") {
      if (seed.lastPrice != null) merged.LastPrice = seed.lastPrice;
    }
    if (merged.Cost == null || merged.Cost === "") {
      if (seed.basePrice != null) merged.Cost = seed.basePrice;
    }
    if (merged.MRP == null || merged.MRP === "") {
      if (seed.mrp != null) merged.MRP = seed.mrp;
    }
    if (merged.OfferPrice == null || merged.OfferPrice === "") {
      if (seed.offerPrice != null) merged.OfferPrice = seed.offerPrice;
    }
    if (merged.GSTTaxName == null || merged.GSTTaxName === "") {
      if (seed.gstTaxName) merged.GSTTaxName = seed.gstTaxName;
      else if (seed.taxCategory) merged.GSTTaxName = seed.taxCategory;
    }
    const seedDescription = seed.description?.trim();
    if (seedDescription && (merged.Description == null || merged.Description === "")) {
      merged.Description = seedDescription;
    }
  }

  const ctx = seed ?? undefined;
  const out: Record<string, unknown> = {};

  for (const [key, raw] of Object.entries(merged)) {
    if (!shouldShowProductMasterField(key)) continue;
    const normKey = normalizeProductFieldKey(key);
    const formatted = formatProductMasterFieldDisplay(key, raw, ctx);
    if (
      normKey === "gsttaxname" ||
      normKey === "producttypename" ||
      normKey === "leadcatname" ||
      normKey === "subcatname" ||
      normKey === "unitname" ||
      ["cost", "mrp", "lastprice", "offerprice"].includes(normKey)
    ) {
      if (formatted) out[key] = formatted;
      continue;
    }
    if (raw == null) continue;
    if (typeof raw === "string" && !raw.trim()) continue;
    out[key] = raw;
  }

  const descriptionDisplay =
    (typeof merged.Description === "string" && merged.Description.trim()) ||
    (typeof merged.Specs === "string" && merged.Specs.trim()) ||
    seed?.description?.trim() ||
    "";
  if (descriptionDisplay) {
    out.Description = descriptionDisplay;
  } else if (seed && Object.prototype.hasOwnProperty.call(seed, "description")) {
    out.Description = "";
  }

  return out;
}