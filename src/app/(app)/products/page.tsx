"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Pencil, Plus, Search, Upload, X } from "lucide-react";
import { Money } from "@/components/ui";
import { MasterDetailDialog } from "@/components/master-detail-dialog";
import { AppPageSkeleton } from "@/components/page-skeleton";
import { useToast } from "@/components/app-toast";
import { hasMasterFields, productMasterFallback } from "@/lib/master-data";
import { mergeSavedProductIntoList } from "@/lib/products-list-api";
import type { ProductsActiveFilter } from "@/lib/products-list-empty";
import {
  applyProductsActiveFilterToSearchParams,
  buildProductsListCommittedSearch,
  oneBasedListPageSlice,
  parseProductsActiveFilterParam,
  parseProductsListUrlState,
  parseProductsPageParam,
  shouldResetProductsPageOnSearch,
} from "@/lib/products-list-url";
import { useListSearchParamsSync } from "@/lib/use-list-search-params-sync";
import { useSyncOneBasedListPageUrl } from "@/lib/use-sync-list-page-url";
import { formatCategoryDisplayLabel } from "@/lib/categories";
import {
  formatProductGstDisplay,
  productListMrpValue,
  productListOfferValue,
} from "@/lib/product-list-display";
import { prepareProductMasterDetailView } from "@/lib/product-master-display";
import {
  productsListEmptyStateMessage,
  productsListFiltersActive,
  productsListRangeSummary,
} from "@/lib/products-list-empty";
import {
  productDisplayId,
  productHumanDisplayId,
} from "@/lib/products/product-display-id";
import {
  INDIAN_GST_SLABS,
  productFormFieldErrors,
  productFormIsValid,
  type ProductFormFieldErrors,
} from "@/lib/products/product-form-validation";
import { productCostFormValue } from "@/lib/products/product-cost-form";
import {
  buildProductCreatePayload,
  buildProductPatchPayload,
} from "@/lib/products/product-form-payload";
import { parseProductGstRatePercent } from "@/lib/products/product-form-validation";
import {
  formatStandardGstCategoryCode,
  syncProductGstFromCategoryChange,
} from "@/lib/products/product-gst-sync";
import { mapProductSaveApiError } from "@/lib/products/product-save-errors";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";

type Product = {
  id: string;
  code: string;
  name: string;
  description: string;
  unit: string;
  productType?: "GOODS" | "SERVICE";
  sourceProductId?: string | null;
  category?: string | null;
  subCategory?: string | null;
  brand?: string | null;
  hsnCode?: string | null;
  gstTaxName?: string | null;
  modelNo?: string | null;
  partNo?: string | null;
  mrp?: number | null;
  openingStock?: number;
  basePrice: number | null;
  offerPrice: number;
  lastPrice?: number | null;
  lastPricedAt?: string | null;
  taxRate: number;
  taxCategory: string;
  masterData?: Record<string, unknown> | null;
  active: boolean;
};

type ProductListResponse = {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
};

const PAGE_SIZE = 50;

const emptyForm = {
  code: "",
  name: "",
  description: "",
  unit: "nos",
  productType: "GOODS" as "GOODS" | "SERVICE",
  category: "",
  brand: "",
  hsnCode: "",
  mrp: "",
  basePrice: "",
  offerPrice: "",
  lastPrice: "",
  taxRate: "18",
  taxCategory: "GST18",
  active: true,
  openingQty: "",
  openingUnitCost: "",
};

const NON_NEGATIVE_NUMERIC_KEYS = new Set([
  "mrp",
  "basePrice",
  "offerPrice",
  "lastPrice",
  "openingQty",
  "openingUnitCost",
]);

const GST_RATE_PERCENT_KEY = "taxRate";
const GST_CATEGORY_KEY = "taxCategory";
const PRODUCT_CODE_KEY = "code";

function productNumberFieldValue(value: number | null | undefined): string {
  if (value == null) return "";
  return String(value);
}

export default function ProductsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [q, setQ] = useState(() => searchParams.get("q") || "");
  const [debouncedQ, setDebouncedQ] = useState(() =>
    (searchParams.get("q") || "").trim()
  );
  const [activeFilter, setActiveFilter] = useState<ProductsActiveFilter>(() =>
    parseProductsActiveFilterParam(searchParams.get("active"))
  );
  const activeFilterRef = useRef<ProductsActiveFilter>(
    parseProductsActiveFilterParam(searchParams.get("active"))
  );
  activeFilterRef.current = activeFilter;
  const pageFromUrl = useMemo(
    () => parseProductsPageParam(searchParams.get("page")),
    [searchParams]
  );
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filtering, setFiltering] = useState(false);
  const [listReady, setListReady] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [importMsg, setImportMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveBannerError, setSaveBannerError] = useState<string | null>(null);
  const [serverCodeError, setServerCodeError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Product | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [, startTransition] = useTransition();
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const hasRowsRef = useRef(false);

  const productModalValidatesOpening = !editing && form.productType === "GOODS";
  const productFieldErrors = useMemo(
    () =>
      productFormFieldErrors(form, {
        includeOpening: productModalValidatesOpening,
      }),
    [form, productModalValidatesOpening]
  );
  const productFormValid = productFormIsValid(form, {
    includeOpening: productModalValidatesOpening,
  });

  const closeProductModal = useCallback(() => {
    if (saving) return;
    setModalOpen(false);
  }, [saving]);

  useDismissOnEscape(modalOpen && !saving, closeProductModal);

  const searchParamsForQRef = useRef(searchParams);
  searchParamsForQRef.current = searchParams;
  const debouncedQRef = useRef(debouncedQ);
  const qRef = useRef(q);
  const debouncedQForSyncRef = useRef(debouncedQ);
  const pageFromUrlRef = useRef(pageFromUrl);

  qRef.current = q;
  debouncedQForSyncRef.current = debouncedQ;
  pageFromUrlRef.current = pageFromUrl;

  const noteListUrlWrite = useListSearchParamsSync<
    ReturnType<typeof parseProductsListUrlState>
  >({
    searchParams,
    parseFromUrl: parseProductsListUrlState,
    applyFromUrl: useCallback((parsed) => {
      setQ(parsed.q);
      const trimmed = parsed.q.trim();
      debouncedQRef.current = trimmed;
      setDebouncedQ(trimmed);
      activeFilterRef.current = parsed.active;
      setActiveFilter(parsed.active);
    }, []),
    buildCommittedSearch: useCallback(
      () =>
        buildProductsListCommittedSearch({
          q: debouncedQForSyncRef.current,
          page: pageFromUrlRef.current,
          active: activeFilter,
        }),
      [activeFilter]
    ),
    isQueryDebounceActive: useCallback(
      () => qRef.current.trim() !== debouncedQForSyncRef.current,
      []
    ),
  });

  useEffect(() => {
    // Invalidate as soon as the box changes — don't wait for debounce, or a
    // late initial/unfiltered response can repaint over newer search results.
    requestIdRef.current += 1;
    abortRef.current?.abort();
    setFiltering(true);
    const timeout = setTimeout(() => {
      const next = q.trim();
      const previous = debouncedQRef.current;
      debouncedQRef.current = next;
      setDebouncedQ(next);
      if (shouldResetProductsPageOnSearch(previous, next)) {
        const params = new URLSearchParams(searchParamsForQRef.current.toString());
        if (next) params.set("q", next);
        else params.delete("q");
        params.delete("page");
        applyProductsActiveFilterToSearchParams(
          params,
          activeFilterRef.current
        );
        const qs = params.toString();
        noteListUrlWrite(params);
        router.replace(qs ? `/products?${qs}` : "/products");
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [q, router, noteListUrlWrite]);

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    if (!hasRowsRef.current) setLoading(true);
    setFiltering(true);
    setListReady(false);
    const params = new URLSearchParams({
      page: String(pageFromUrl),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedQ) params.set("q", debouncedQ);
    if (activeFilter !== "all") params.set("active", activeFilter);
    try {
      const res = await fetch(`/api/products?${params}`, {
        signal: ac.signal,
        cache: "no-store",
      });
      const data = (await res.json()) as ProductListResponse | Product[];
      // Drop stale responses so a slow initial load cannot overwrite newer search results (KAN-20).
      if (requestId !== requestIdRef.current) return;
      if (Array.isArray(data)) {
        const rows = data;
        startTransition(() => {
          if (requestId !== requestIdRef.current) return;
          hasRowsRef.current = rows.length > 0;
          setProducts(rows);
          setTotal(rows.length);
          setListReady(true);
        });
      } else {
        const items = Array.isArray(data.items) ? data.items : [];
        const totalCount = Number(data.total) || 0;
        startTransition(() => {
          if (requestId !== requestIdRef.current) return;
          hasRowsRef.current = items.length > 0;
          setProducts(items);
          setTotal(totalCount);
          setListReady(true);
        });
      }
    } catch (err) {
      if (ac.signal.aborted) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setFiltering(false);
      }
    }
  }, [activeFilter, debouncedQ, pageFromUrl]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openDetail(p: Product) {
    setDetail(p);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/products/${p.id}`);
      const data = await res.json();
      if (res.ok) setDetail(data);
    } finally {
      setDetailLoading(false);
    }
  }

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setSaveBannerError(null);
    setServerCodeError(null);
    setModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setSaveBannerError(null);
    setServerCodeError(null);
    setForm({
      code: p.code,
      name: p.name,
      description: p.description,
      unit: p.unit,
      productType: p.productType === "SERVICE" ? "SERVICE" : "GOODS",
      category: p.category || "",
      brand: p.brand || "",
      hsnCode: p.hsnCode || "",
      mrp: productNumberFieldValue(p.mrp),
      basePrice: productCostFormValue(p.basePrice),
      offerPrice: productNumberFieldValue(p.offerPrice),
      lastPrice: productNumberFieldValue(p.lastPrice),
      taxRate: productNumberFieldValue(p.taxRate),
      taxCategory: p.taxCategory,
      active: p.active,
      openingQty: "",
      openingUnitCost: productCostFormValue(p.basePrice),
    });
    setModalOpen(true);
  }

  function applyProductFormFieldChange(
    key: keyof typeof emptyForm,
    rawValue: string,
    type: "text" | "number"
  ) {
    if (key === PRODUCT_CODE_KEY) {
      setServerCodeError(null);
    }
    setSaveBannerError(null);

    setForm((f) => {
      const isNonNegativeNumeric = NON_NEGATIVE_NUMERIC_KEYS.has(key);
      const value =
        type === "number" && !isNonNegativeNumeric
          ? Number(rawValue)
          : rawValue;
      const next = { ...f, [key]: value } as typeof f;

      if (key === GST_RATE_PERCENT_KEY) {
        const rate = parseProductGstRatePercent(String(rawValue));
        next.taxCategory = formatStandardGstCategoryCode(rate);
      } else if (key === GST_CATEGORY_KEY) {
        const synced = syncProductGstFromCategoryChange(
          String(rawValue),
          parseProductGstRatePercent(f.taxRate)
        );
        next.taxCategory = synced.taxCategory;
        next.taxRate = String(synced.taxRate);
      }

      return next;
    });
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveBannerError(null);
    setServerCodeError(null);
    const url = editing ? `/api/products/${editing.id}` : "/api/products";
    const method = editing ? "PATCH" : "POST";
    const payload = editing
      ? buildProductPatchPayload(form, editing.basePrice)
      : buildProductCreatePayload(form);
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const mapped = mapProductSaveApiError(res.status, err);
      if (mapped.code) setServerCodeError(mapped.code);
      if (mapped.banner) setSaveBannerError(mapped.banner);
      if (!mapped.code && !mapped.banner) {
        setSaveBannerError("Save failed");
      }
      return;
    }
    const saved = (await res.json()) as Product;
    setModalOpen(false);
    toast(editing ? "Product updated" : "Product created");
    startTransition(() => {
      setProducts((prev) => mergeSavedProductIntoList(prev, saved));
      setDetail((current) =>
        current?.id === saved.id ? { ...current, ...saved } : current
      );
    });
    await load();
  }

  async function onImport(file: File) {
    setImportMsg("Importing…");
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/products/import", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      setImportMsg(data.error || "Import failed");
      return;
    }
    setImportMsg(`Imported ${data.total}: ${data.created} created, ${data.updated} updated`);
    await load();
  }

  async function deactivate(id: string) {
    if (!confirm("Deactivate this product?")) return;
    await fetch(`/api/products/${id}`, { method: "DELETE" });
    await load();
  }

  const pending = loading || filtering;
  const { page: listPage, totalPages, from, to } = useMemo(
    () =>
      oneBasedListPageSlice({
        page: pageFromUrl,
        total,
        pageSize: PAGE_SIZE,
      }),
    [pageFromUrl, total]
  );
  const filtersActive = productsListFiltersActive(debouncedQ, activeFilter);

  const goPage = useCallback(
    (next: number) => {
      const clamped = Math.max(1, Math.min(next, totalPages));
      const params = new URLSearchParams(searchParams.toString());
      if (clamped <= 1) params.delete("page");
      else params.set("page", String(clamped));
      const qs = params.toString();
      noteListUrlWrite(params);
      router.replace(qs ? `/products?${qs}` : "/products");
    },
    [router, searchParams, totalPages, noteListUrlWrite]
  );

  useSyncOneBasedListPageUrl({
    pageParamRaw: searchParams.get("page"),
    pageFromUrl,
    total,
    pageSize: PAGE_SIZE,
    pending,
    listReady,
    replacePage: goPage,
  });

  function clearListFilters() {
    qRef.current = "";
    debouncedQRef.current = "";
    debouncedQForSyncRef.current = "";
    activeFilterRef.current = "all";
    setQ("");
    setDebouncedQ("");
    setActiveFilter("all");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("q");
    params.delete("page");
    applyProductsActiveFilterToSearchParams(params, "all");
    const qs = params.toString();
    noteListUrlWrite(params);
    router.replace(qs ? `/products?${qs}` : "/products");
  }

  // Initial client fetch: keep a route-level skeleton so soft-nav never lands on
  // a stale prior page + empty "Loading…" table.
  if (loading && products.length === 0) {
    return <AppPageSkeleton variant="table" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Product catalog</h1>
          <p className="mt-1 text-sm text-mid-green">
            Product master from Excel — click a row for the full record
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-light-green/40 bg-white/50 px-3 py-2 text-sm hover:bg-light-green/20">
            <Upload className="h-4 w-4 text-mid-green" strokeWidth={1.5} />
            Import CSV/XLSX
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onImport(f);
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-mid-green px-3 py-2 text-sm font-medium text-background hover:bg-dark-secondary"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            Add product
          </button>
        </div>
      </div>

      {importMsg ? <p className="text-sm text-mid-green">{importMsg}</p> : null}

      <div className="flex flex-wrap items-center gap-3 pr-3 sm:pr-44">
        <div className="relative min-w-[240px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mid-green"
            strokeWidth={1.5}
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search ID, name, category, brand, HSN…"
            aria-label="Search products"
            aria-busy={pending}
            className="w-full rounded-lg border border-light-green/40 bg-white/50 py-2 pl-9 pr-3 text-sm outline-none focus:border-mid-green"
          />
        </div>
        <select
          value={activeFilter}
          aria-label="Product status"
          onChange={(e) => {
            const next = e.target.value as ProductsActiveFilter;
            activeFilterRef.current = next;
            setActiveFilter(next);
            const params = new URLSearchParams(searchParams.toString());
            params.delete("page");
            applyProductsActiveFilterToSearchParams(params, next);
            const qs = params.toString();
            noteListUrlWrite(params);
            router.replace(qs ? `/products?${qs}` : "/products");
          }}
          className="rounded-lg border border-light-green/40 bg-white/50 px-3 py-2 text-sm outline-none"
        >
          <option value="all">All</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        <span className="text-sm text-mid-green tabular-nums">
          {productsListRangeSummary({
            total,
            from,
            to,
            pending,
            hasRowSlice: products.length > 0,
          })}
        </span>
        {total > 0 ? (
          <div className="flex items-center gap-2 text-sm">
            <button
              type="button"
              disabled={listPage <= 1 || pending}
              onClick={() => goPage(listPage - 1)}
              className="rounded-lg border border-light-green/50 bg-white/50 px-3 py-1.5 disabled:opacity-50"
            >
              Previous
            </button>
            <span className="tabular-nums text-mid-green">
              Page {listPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={listPage >= totalPages || pending}
              onClick={() => goPage(listPage + 1)}
              className="rounded-lg border border-light-green/50 bg-white/50 px-3 py-1.5 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-xl bg-white/40 shadow-[0_4px_20px_rgba(11,43,38,0.06)]">
        <div className={pending && products.length > 0 ? "relative opacity-60" : undefined}>
          {pending && products.length > 0 ? (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-white/70 px-4 py-2 text-center text-xs text-mid-green">
              Updating results…
            </div>
          ) : null}
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-dark-secondary/5 text-mid-green">
              <tr>
                <th className="px-4 py-3 font-medium">Product ID</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Brand</th>
                <th className="px-4 py-3 font-medium">HSN</th>
                <th className="px-4 py-3 font-medium">GST</th>
                <th className="px-4 py-3 font-medium">Unit</th>
                <th className="px-4 py-3 font-medium text-right">MRP</th>
                <th className="px-4 py-3 font-medium text-right">Offer</th>
                <th className="px-4 py-3 font-medium text-right">Last price</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-mid-green">
                    <p>{productsListEmptyStateMessage(filtersActive)}</p>
                    {filtersActive ? (
                      <button
                        type="button"
                        className="mt-2 text-sm font-medium text-mid-green hover:underline"
                        onClick={clearListFilters}
                      >
                        Clear filters
                      </button>
                    ) : null}
                  </td>
                </tr>
              ) : (
                products.map((p, i) => {
                  const mrpDisplay = productListMrpValue(p.mrp);
                  const offerDisplay = productListOfferValue(p.offerPrice);
                  return (
                  <tr
                    key={p.id}
                    className={`cursor-pointer hover:bg-light-green/15 ${i % 2 === 1 ? "bg-light-green/10" : ""}`}
                    onClick={() => void openDetail(p)}
                  >
                    <td className="px-4 py-3 font-medium">{productDisplayId(p)}</td>
                    <td className="px-4 py-3">
                      <div>{p.name}</div>
                      {p.modelNo ? (
                        <div className="text-xs text-mid-green">Model {p.modelNo}</div>
                      ) : p.description ? (
                        <div className="text-xs text-mid-green line-clamp-1">{p.description}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-mid-green">
                      <div>
                        {p.category ? formatCategoryDisplayLabel(p.category) : "—"}
                      </div>
                      {p.subCategory ? (
                        <div className="text-[11px] opacity-80">
                          {formatCategoryDisplayLabel(p.subCategory)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs">{p.brand || "—"}</td>
                    <td className="px-4 py-3 font-mono text-xs">{p.hsnCode || "—"}</td>
                    <td className="px-4 py-3 text-xs">
                      {formatProductGstDisplay({
                        gstTaxName: p.gstTaxName,
                        taxCategory: p.taxCategory,
                        taxRate: p.taxRate,
                      })}
                    </td>
                    <td className="px-4 py-3">{p.unit}</td>
                    <td className="px-4 py-3 text-right">
                      {mrpDisplay != null ? (
                        <Money value={mrpDisplay} />
                      ) : (
                        <span className="text-mid-green">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {offerDisplay != null ? (
                        <Money value={offerDisplay} />
                      ) : (
                        <span className="text-mid-green">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {p.lastPrice != null && p.lastPrice > 0 ? (
                        <Money value={p.lastPrice} />
                      ) : (
                        <span className="text-mid-green">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(p);
                          }}
                          className="rounded p-1.5 text-mid-green hover:bg-light-green/30"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                        {p.active ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void deactivate(p.id);
                            }}
                            className="rounded p-1.5 text-dark-primary/60 hover:bg-light-green/30"
                            title="Deactivate"
                          >
                            <X className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-24 pr-3 sm:pr-44 text-sm">
          <p className="text-mid-green tabular-nums">
            {from}–{to} of {pending ? "…" : total} · Page {listPage} of {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={listPage <= 1 || pending}
              onClick={() => goPage(listPage - 1)}
              className="rounded-lg border border-light-green/50 bg-white/50 px-3 py-1.5 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={listPage >= totalPages || pending}
              onClick={() => goPage(listPage + 1)}
              className="rounded-lg border border-light-green/50 bg-white/50 px-3 py-1.5 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {detail ? (
        <MasterDetailDialog
          kind="product"
          title={detail.name}
          subtitle={[
            productHumanDisplayId(detail),
            detail.category ? formatCategoryDisplayLabel(detail.category) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          badge={(() => {
            const gst = formatProductGstDisplay({
              gstTaxName: detail.gstTaxName,
              taxCategory: detail.taxCategory,
              taxRate: detail.taxRate,
            });
            return gst === "—" ? null : gst;
          })()}
          loading={detailLoading}
          data={prepareProductMasterDetailView(
            hasMasterFields(detail.masterData)
              ? (detail.masterData as Record<string, unknown>)
              : productMasterFallback(detail),
            detail
          )}
          onClose={() => setDetail(null)}
          actions={
            <button
              type="button"
              onClick={() => {
                setDetail(null);
                openEdit(detail);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-mid-green/40 px-3 py-1.5 text-sm text-mid-green hover:bg-mid-green/10"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
              Edit
            </button>
          }
        />
      ) : null}

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/40 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
          {...dialogBackdropDismissProps(closeProductModal)}
        >
          <form
            onSubmit={onSave}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-background p-6 shadow-xl"
          >
            <h2 id="product-modal-title" className="text-lg font-semibold">
              {editing ? "Edit product" : "Add product"}
            </h2>
            {saveBannerError ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                {saveBannerError}
              </p>
            ) : null}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {editing ? (
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-mid-green">Product ID</span>
                  <input
                    readOnly
                    value={productDisplayId(editing)}
                    className="w-full rounded-lg border border-light-green/30 bg-dark-secondary/5 px-3 py-2 text-mid-green"
                  />
                </label>
              ) : null}
              <label className="block text-sm sm:col-span-1">
                <span className="mb-1 block text-mid-green">Type</span>
                <select
                  value={form.productType}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      productType: e.target.value as "GOODS" | "SERVICE",
                    }))
                  }
                  className="w-full rounded-lg border border-light-green/40 bg-white/60 px-3 py-2 outline-none focus:border-mid-green"
                >
                  <option value="GOODS">Goods (inventory)</option>
                  <option value="SERVICE">Service (no stock)</option>
                </select>
              </label>
              {(
                [
                  ...(editing
                    ? ([] as const)
                    : ([["code", "Code", "text"]] as const)),
                  ["name", "Name", "text"],
                  ["category", "Category", "text"],
                  ["brand", "Brand", "text"],
                  ["hsnCode", "Code (HSN / comm)", "text"],
                  ["unit", "Unit", "text"],
                  ["taxCategory", "GST", "text"],
                  ["taxRate", "GST rate %", "text"],
                  ["mrp", "MRP", "number"],
                  ["basePrice", "Cost", "number"],
                  ["offerPrice", "Offer price", "number"],
                  ["lastPrice", "Last price", "number"],
                ] as const
              ).map(([key, label, type]) => {
                const fieldKey = key as keyof ProductFormFieldErrors;
                const fieldError = productFieldErrors[fieldKey];
                const codeError =
                  key === PRODUCT_CODE_KEY ? serverCodeError : null;
                const displayError = codeError || fieldError;
                const isNonNegativeNumeric = NON_NEGATIVE_NUMERIC_KEYS.has(key);
                const isGstRatePercent = key === GST_RATE_PERCENT_KEY;
                const costPlaceholder =
                  key === "basePrice" ? undefined : isNonNegativeNumeric ? "0" : undefined;
                if (isGstRatePercent) {
                  return (
                    <label key={key} className="block text-sm sm:col-span-1">
                      <span className="mb-1 block text-mid-green">{label}</span>
                      <select
                        value={form.taxRate}
                        onChange={(e) =>
                          applyProductFormFieldChange(key, e.target.value, "text")
                        }
                        aria-invalid={displayError ? true : undefined}
                        className={`w-full rounded-lg border bg-white/60 px-3 py-2 outline-none focus:border-mid-green ${
                          displayError ? "border-red-400" : "border-light-green/40"
                        }`}
                      >
                        {INDIAN_GST_SLABS.map((slab) => (
                          <option key={slab} value={String(slab)}>
                            {slab}%
                          </option>
                        ))}
                      </select>
                      {displayError ? (
                        <p className="mt-1 text-xs text-red-600">{displayError}</p>
                      ) : null}
                    </label>
                  );
                }
                return (
                <label key={key} className="block text-sm sm:col-span-1">
                  <span className="mb-1 block text-mid-green">{label}</span>
                  <input
                    type={type}
                    inputMode={
                      type === "number"
                          ? "decimal"
                          : undefined
                    }
                    min={isNonNegativeNumeric ? 0 : undefined}
                    step={type === "number" ? "0.01" : undefined}
                    placeholder={costPlaceholder}
                    value={form[key] as string | number}
                    onChange={(e) =>
                      applyProductFormFieldChange(key, e.target.value, type)
                    }
                    aria-invalid={displayError ? true : undefined}
                    className={`w-full rounded-lg border bg-white/60 px-3 py-2 outline-none focus:border-mid-green ${
                      displayError ? "border-red-400" : "border-light-green/40"
                    }`}
                    required={key === "code" || key === "name"}
                  />
                  {displayError ? (
                    <p className="mt-1 text-xs text-red-600">{displayError}</p>
                  ) : null}
                </label>
              );
              })}
              {!editing && form.productType === "GOODS" ? (
                <>
                  <label className="block text-sm sm:col-span-1">
                    <span className="mb-1 block text-mid-green">Opening qty</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="0"
                      value={form.openingQty}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, openingQty: e.target.value }))
                      }
                      aria-invalid={productFieldErrors.openingQty ? true : undefined}
                      className={`w-full rounded-lg border bg-white/60 px-3 py-2 outline-none focus:border-mid-green ${
                        productFieldErrors.openingQty
                          ? "border-red-400"
                          : "border-light-green/40"
                      }`}
                    />
                    {productFieldErrors.openingQty ? (
                      <p className="mt-1 text-xs text-red-600">
                        {productFieldErrors.openingQty}
                      </p>
                    ) : null}
                  </label>
                  <label className="block text-sm sm:col-span-1">
                    <span className="mb-1 block text-mid-green">Opening unit cost</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="0"
                      value={form.openingUnitCost}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, openingUnitCost: e.target.value }))
                      }
                      aria-invalid={productFieldErrors.openingUnitCost ? true : undefined}
                      className={`w-full rounded-lg border bg-white/60 px-3 py-2 outline-none focus:border-mid-green ${
                        productFieldErrors.openingUnitCost
                          ? "border-red-400"
                          : "border-light-green/40"
                      }`}
                    />
                    {productFieldErrors.openingUnitCost ? (
                      <p className="mt-1 text-xs text-red-600">
                        {productFieldErrors.openingUnitCost}
                      </p>
                    ) : null}
                  </label>
                </>
              ) : null}
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block text-mid-green">Description</span>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={3}
                  className="w-full rounded-lg border border-light-green/40 bg-white/60 px-3 py-2 outline-none focus:border-mid-green"
                />
              </label>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                />
                Active
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeProductModal}
                className="rounded-lg px-4 py-2 text-sm text-mid-green hover:bg-light-green/20"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !productFormValid}
                className="rounded-lg bg-mid-green px-4 py-2 text-sm font-medium text-background hover:bg-dark-secondary disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
