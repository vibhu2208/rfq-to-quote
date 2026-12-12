"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MasterDetailDialog } from "@/components/master-detail-dialog";
import {
  catalogProductRefLabel,
  hasMasterFields,
  productMasterFallback,
  type ProductMasterSeed,
} from "@/lib/master-data";
import { formatCategoryDisplayLabel } from "@/lib/categories";
import { formatProductGstDisplay } from "@/lib/product-list-display";
import { prepareProductMasterDetailView } from "@/lib/product-master-display";

export type ProductDetailRecord = ProductMasterSeed & {
  id: string;
  code: string;
  name: string;
  description?: string;
  unit?: string;
  taxRate?: number;
  taxCategory?: string;
  masterData?: Record<string, unknown> | null;
  active?: boolean;
};

export function ProductDetailDialog({
  productId,
  seed,
  actions,
  onClose,
}: {
  productId: string;
  seed?: Partial<ProductDetailRecord> | null;
  actions?: ReactNode;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<ProductDetailRecord | null>(() =>
    seed
      ? {
          id: productId,
          code: seed.code || "",
          name: seed.name || "",
          ...seed,
        }
      : null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    void (async () => {
      try {
        const res = await fetch(`/api/products/${productId}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(typeof data?.error === "string" ? data.error : "Product not found");
          return;
        }
        setDetail(data as ProductDetailRecord);
      } catch {
        if (!cancelled) setError("Failed to load product details");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const title = detail?.name || seed?.name || "Product details";
  const subtitle = catalogProductRefLabel({
    sourceProductId: detail?.sourceProductId ?? seed?.sourceProductId,
    code: detail?.code ?? seed?.code,
    name: undefined,
  });
  const category = detail?.category ?? seed?.category;
  const gstBadge = formatProductGstDisplay({
    gstTaxName: detail?.gstTaxName ?? seed?.gstTaxName,
    taxCategory: detail?.taxCategory ?? seed?.taxCategory,
    taxRate: detail?.taxRate ?? seed?.taxRate,
  });
  const badge = gstBadge === "—" ? null : gstBadge;

  const masterSource = detail || seed;
  const rawMaster = masterSource
    ? hasMasterFields(detail?.masterData)
      ? (detail!.masterData as Record<string, unknown>)
      : productMasterFallback(masterSource)
    : {};
  const data =
    masterSource && Object.keys(rawMaster).length > 0
      ? prepareProductMasterDetailView(rawMaster, masterSource)
      : {};

  return (
    <MasterDetailDialog
      kind="product"
      title={title}
      subtitle={[
        subtitle !== "Mapped product" ? subtitle : null,
        category ? formatCategoryDisplayLabel(category) : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      badge={badge}
      loading={loading}
      data={data}
      onClose={onClose}
      actions={actions}
    >
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
    </MasterDetailDialog>
  );
}
