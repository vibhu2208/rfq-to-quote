"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchInventoryBalancesMap,
  rfqKeys,
  stableSortedProductIdsKey,
} from "@/lib/rfq/query";
import { createPortal } from "react-dom";
import { ChevronDown, Package, Plus, Search, X } from "lucide-react";
import { Money } from "@/components/ui";
import {
  RFQ_CATALOG_SEARCH_DEBOUNCE_MS,
  rfqCatalogSearchOutcomeFromResponse,
  rfqCatalogSearchRequestSettles,
  rfqCatalogSearchShouldClearLoading,
} from "@/lib/rfq-catalog-product-search";

export type PickableProduct = {
  id: string;
  code: string;
  name: string;
  description: string;
  unit: string;
  offerPrice: number;
  lastPrice?: number | null;
  taxRate: number;
};

type InventoryBalance = {
  productId: string;
  quantityOnHand: number;
  product: {
    id: string;
    code: string;
    name: string;
    unit: string;
  };
};

function stockLabel(qty: number | undefined, unit?: string): string {
  if (qty == null) return "—";
  return `${qty} ${unit || "pcs"}`;
}

function subscribeNever() {
  return () => {};
}

function clientMountedSnapshot() {
  return true;
}

function clientMountedServerSnapshot() {
  return false;
}

function StockBadge({
  qty,
  unit,
  required,
}: {
  qty: number | undefined;
  unit?: string;
  required?: number;
}) {
  const low = required != null && qty != null && qty < required;
  const out = qty != null && qty <= 0;

  return (
    <span
      className={`tabular-nums ${
        out ? "text-dark-primary" : low ? "text-amber-700" : "text-mid-green"
      }`}
    >
      {qty == null ? "—" : stockLabel(qty, unit)}
      {low && qty != null && qty > 0 ? (
        <span className="ml-1 text-[10px] font-medium uppercase tracking-wide">Low</span>
      ) : null}
      {out ? (
        <span className="ml-1 text-[10px] font-medium uppercase tracking-wide">Out</span>
      ) : null}
    </span>
  );
}

export function useInventoryMap(
  enabled = true,
  productIds?: string[] | null
) {
  const scopedKey = stableSortedProductIdsKey(productIds);
  const fetchEnabled =
    enabled && (productIds == null || productIds.length > 0);

  const { data, isFetching, isLoading } = useQuery({
    queryKey: rfqKeys.inventoryBalances(scopedKey),
    queryFn: ({ signal }) => fetchInventoryBalancesMap(scopedKey, signal),
    enabled: fetchEnabled,
    placeholderData: (previous) => previous,
  });

  const inventoryMap =
    !fetchEnabled || (productIds != null && productIds.length === 0)
      ? {}
      : (data ?? {});

  const ids = productIds ?? [];
  const inventorySettled =
    !fetchEnabled ||
    ids.length === 0 ||
    (data != null &&
      ids.every((id) => Object.prototype.hasOwnProperty.call(data, id)));

  return {
    inventoryMap,
    inventoryLoading: fetchEnabled && (isLoading || isFetching || !inventorySettled),
  };
}

type DropdownRect = { top: number; left: number; width: number };

function SearchResultRow({
  product,
  inventoryMap,
  requiredQty,
  onSelect,
}: {
  product: PickableProduct;
  inventoryMap: Record<string, number>;
  requiredQty?: number;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-light-green/15 px-3 py-2.5 text-left last:border-b-0 hover:bg-light-green/15"
    >
      <div className="min-w-0">
        <div className="truncate text-sm font-medium text-dark-primary">{product.name}</div>
        <div className="mt-0.5 truncate text-xs text-mid-green">{product.code}</div>
      </div>
      <div className="text-right text-xs">
        <div className="text-mid-green">Stock</div>
        <StockBadge
          qty={inventoryMap[product.id]}
          unit={product.unit}
          required={requiredQty}
        />
      </div>
      <div className="text-right text-sm tabular-nums text-dark-primary">
        {(product.lastPrice ?? product.offerPrice) > 0 ? (
          <span className="font-semibold">
            <Money value={product.lastPrice ?? product.offerPrice} />
          </span>
        ) : (
          <span className="text-xs font-medium text-mid-green">No catalog price</span>
        )}
      </div>
    </button>
  );
}

type ProductSearchProps = {
  placeholder?: string;
  inventoryMap: Record<string, number>;
  onSelect: (product: PickableProduct) => void;
  requiredQty?: number;
  autoFocus?: boolean;
  onClose?: () => void;
  label?: string;
  onAddMissing?: (query: string) => void;
};

export function RfqProductSearch({
  placeholder = "Type product name or code…",
  inventoryMap,
  onSelect,
  requiredQty,
  autoFocus = false,
  onClose,
  label,
  onAddMissing,
}: ProductSearchProps) {
  const listId = useId();
  const inputId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<PickableProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [settledSearchQ, setSettledSearchQ] = useState("");
  const searchRequestIdRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  const [rect, setRect] = useState<DropdownRect | null>(null);
  const mounted = useSyncExternalStore(
    subscribeNever,
    clientMountedSnapshot,
    clientMountedServerSnapshot
  );

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const updateRect = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    setRect({
      top: box.bottom + 6,
      left: box.left,
      width: Math.max(box.width, 320),
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updateRect();
    const onScrollOrResize = () => updateRect();
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, updateRect]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target)) return;
      const portal = document.getElementById(listId);
      if (portal?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open, listId]);

  const canSearch = open && q.trim().length >= 1;
  const displayHits = canSearch && settledSearchQ === q ? hits : [];
  const displayLoading = canSearch && (loading || settledSearchQ !== q);
  const displaySearchError = canSearch ? searchError : "";

  useEffect(() => {
    if (!canSearch) return;
    const t = setTimeout(() => {
      const requestId = ++searchRequestIdRef.current;
      searchAbortRef.current?.abort();
      const ac = new AbortController();
      searchAbortRef.current = ac;
      setLoading(true);
      setSearchError("");
      void (async () => {
        try {
          const res = await fetch(
            `/api/products?q=${encodeURIComponent(q)}&active=true&take=10`,
            { signal: ac.signal }
          );
          const data = await res.json();
          const outcome = rfqCatalogSearchOutcomeFromResponse({
            requestId,
            currentId: searchRequestIdRef.current,
            aborted: ac.signal.aborted,
            ok: res.ok,
            rows: data,
            fallbackMessage:
              typeof data?.error === "string"
                ? data.error
                : "Could not search catalog",
          });
          if (!rfqCatalogSearchShouldClearLoading(outcome)) return;
          setLoading(false);
          if (outcome.kind === "http_error" || outcome.kind === "network_error") {
            setSearchError(outcome.message);
            if (rfqCatalogSearchRequestSettles(requestId, searchRequestIdRef.current)) {
              setHits([]);
              setSettledSearchQ(q);
            }
            return;
          }
          if (outcome.kind !== "settled") return;
          setSettledSearchQ(q);
          const rows = outcome.products as Array<
            PickableProduct & { sellPrice?: number; mrp?: number | null }
          >;
          setHits(
            rows.map((p) => ({
                ...p,
                offerPrice:
                  (p.sellPrice && p.sellPrice > 0
                    ? p.sellPrice
                    : p.lastPrice && p.lastPrice > 0
                      ? p.lastPrice
                      : p.offerPrice) || 0,
              })
            )
          );
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          const outcome = rfqCatalogSearchOutcomeFromResponse({
            requestId,
            currentId: searchRequestIdRef.current,
            aborted: ac.signal.aborted,
            ok: false,
            rows: null,
            fallbackMessage: "Could not search catalog",
          });
          if (outcome.kind === "network_error" || outcome.kind === "http_error") {
            if (rfqCatalogSearchShouldClearLoading(outcome)) {
              setLoading(false);
              setSearchError(outcome.message);
              setHits([]);
              setSettledSearchQ(q);
            }
          }
        }
      })();
    }, RFQ_CATALOG_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
    };
  }, [q, open, canSearch]);

  function pick(product: PickableProduct) {
    onSelect(product);
    setQ("");
    setHits([]);
    setOpen(false);
    onClose?.();
  }

  const dropdown =
    open && mounted && rect ? (
      <div
        id={listId}
        role="listbox"
        style={{
          position: "fixed",
          top: rect.top,
          left: rect.left,
          width: rect.width,
          zIndex: 60,
        }}
        className="overflow-hidden rounded-xl border border-light-green/50 bg-background shadow-xl"
      >
        <div className="border-b border-light-green/20 bg-dark-secondary/5 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-mid-green">
          <span className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-3">
            <span>Product</span>
            <span className="w-16 text-right">Stock</span>
            <span className="w-20 text-right">Price</span>
          </span>
        </div>
        <div className="max-h-64 overflow-y-auto">
          {!canSearch ? (
            <p className="px-3 py-4 text-sm text-mid-green">Start typing to search</p>
          ) : displaySearchError ? (
            <p className="px-3 py-4 text-sm text-rose-700">{displaySearchError}</p>
          ) : displayLoading ? (
            <p className="px-3 py-4 text-sm text-mid-green">Searching…</p>
          ) : displayHits.length === 0 ? (
            <div className="px-3 py-4">
              <p className="text-sm text-mid-green">No products found</p>
              {onAddMissing ? (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onAddMissing(q.trim());
                    setOpen(false);
                    onClose?.();
                  }}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-mid-green underline-offset-2 hover:text-dark-primary hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Add{q.trim() ? ` “${q.trim()}”` : " this item"} to catalog
                </button>
              ) : null}
            </div>
          ) : (
            displayHits.map((h) => (
              <SearchResultRow
                key={h.id}
                product={h}
                inventoryMap={inventoryMap}
                requiredQty={requiredQty}
                onSelect={() => pick(h)}
              />
            ))
          )}
        </div>
      </div>
    ) : null;

  return (
    <div ref={rootRef} className="relative">
      {label ? (
        <label htmlFor={inputId} className="mb-1.5 block text-xs font-medium text-mid-green">
          {label}
        </label>
      ) : null}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mid-green" />
          <input
            ref={inputRef}
            id={inputId}
            value={q}
            onChange={(e) => {
              const next = e.target.value;
              setQ(next);
              if (!next.trim()) {
                setHits([]);
                setSearchError("");
                setLoading(false);
              }
              setOpen(true);
              updateRect();
            }}
            onFocus={() => {
              setOpen(true);
              updateRect();
            }}
            placeholder={placeholder}
            aria-label={label || "Search catalog"}
            className="w-full rounded-lg border border-light-green/40 bg-background py-2 pl-9 pr-3 text-sm outline-none focus:border-mid-green"
          />
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-light-green/40 p-2 text-mid-green hover:bg-light-green/15"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      {dropdown && createPortal(dropdown, document.body)}
    </div>
  );
}

type InventoryPickerProps = {
  inventoryMap: Record<string, number>;
  onSelect: (product: PickableProduct) => void;
  loading?: boolean;
};

export function RfqInventoryPicker({
  onSelect,
  loading = false,
}: InventoryPickerProps) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<
    Array<{
      productId: string;
      quantityOnHand: number;
      product: PickableProduct;
    }>
  >([]);
  const [fetching, setFetching] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      setFetching(true);
      const res = await fetch("/api/inventory/balances?sync=false");
      if (!res.ok) {
        if (!cancelled) setFetching(false);
        return;
      }
      const data = await res.json();
      const balances = (data.balances || []) as InventoryBalance[];
      const productsRes = await fetch("/api/products?active=true&take=500");
      const products = productsRes.ok ? ((await productsRes.json()) as PickableProduct[]) : [];
      const byId = new Map(products.map((p) => [p.id, p]));

      const merged = balances
        .map((b) => {
          const p = byId.get(b.product.id);
          if (!p) return null;
          return {
            productId: b.productId,
            quantityOnHand: b.quantityOnHand,
            product: p,
          };
        })
        .filter(Boolean) as Array<{
        productId: string;
        quantityOnHand: number;
        product: PickableProduct;
      }>;

      if (!cancelled) {
        setRows(merged);
        setFetching(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const filtered = rows.filter((row) => {
    if (!q.trim()) return true;
    const blob = `${row.product.code} ${row.product.name}`.toLowerCase();
    return q
      .toLowerCase()
      .split(/\s+/)
      .every((t) => blob.includes(t));
  });

  return (
    <div className="rounded-lg border border-light-green/30">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm"
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-2 font-medium text-mid-green">
          <Package className="h-4 w-4" />
          Browse inventory
        </span>
        <ChevronDown
          className={`h-4 w-4 text-mid-green transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? (
        <div className="border-t border-light-green/20 p-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter in-stock products…"
            className="mb-2 w-full rounded-lg border border-light-green/40 bg-background px-3 py-2 text-sm outline-none focus:border-mid-green"
          />
          {loading || fetching ? (
            <p className="py-3 text-sm text-mid-green">Loading inventory…</p>
          ) : filtered.length === 0 ? (
            <p className="py-3 text-sm text-mid-green">
              No stocked products found.{" "}
              <Link href="/inventory" className="underline">
                Open inventory
              </Link>
            </p>
          ) : (
            <div className="max-h-52 overflow-y-auto rounded-lg border border-light-green/20">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-background text-xs text-mid-green">
                  <tr>
                    <th className="px-3 py-2 font-medium">Product</th>
                    <th className="px-3 py-2 text-right font-medium">Stock</th>
                    <th className="px-3 py-2 text-right font-medium">Price</th>
                    <th className="w-20 px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 50).map((row) => (
                    <tr key={row.productId} className="border-t border-light-green/10">
                      <td className="px-3 py-2">
                        <div className="font-medium">{row.product.code}</div>
                        <div className="line-clamp-1 text-xs text-mid-green">{row.product.name}</div>
                      </td>
                      <td className="px-3 py-2 text-right text-xs tabular-nums">
                        {stockLabel(row.quantityOnHand, row.product.unit)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        <Money value={row.product.offerPrice} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onSelect(row.product)}
                          className="rounded-md border border-mid-green/40 px-2 py-1 text-xs font-medium hover:bg-light-green/20"
                        >
                          Select
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function ProductStockCell({
  productId,
  unit,
  inventoryMap,
  requiredQty,
}: {
  productId: string;
  unit: string;
  inventoryMap: Record<string, number>;
  requiredQty?: number;
}) {
  return (
    <StockBadge qty={inventoryMap[productId]} unit={unit} required={requiredQty} />
  );
}
