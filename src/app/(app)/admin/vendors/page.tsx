"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  FormEvent,
  ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Link2Off,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { formatCategoryDisplayLabel, PRODUCT_CATEGORIES } from "@/lib/categories";
import {
  canRemoveSubcategoryBucket,
  countNamedSubcategoryRows,
  countUniqueMappedPocs,
  countVendorMappingCategories,
  countVendorMappingSubcategories,
  filterRealCompanyLevelContacts,
  summarizeTaxonomyCoverage,
  vendorMappingGroupLabel,
} from "@/lib/vendor-mapping-counts";
import {
  NEW_VENDOR_MAP_SAVE_DISABLED_TITLE,
  hasNewVendorMapRequiredFields,
  validateNewVendorMapForm,
} from "@/lib/vendor-mapping-form";
import {
  assignCategoryModalEscapeActive,
  vendorMappingListLoadSettles,
} from "@/lib/admin-vendor-list-fetch";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";
import {
  COVERAGE_TOTALS_TITLE,
  PRIMARY_POC_TITLE,
  assignMappingHelp,
  assignMappingSaveLabel,
  taxonomySourceLabel,
} from "@/lib/vendor-mapping-labels";
import {
  applyTaxonomyUnlink,
  nextDistinctVendorCountAfterMap,
  remainingCategorySubcategories,
  vendorHasCategoryMapping,
} from "@/lib/vendor-taxonomy-counts";
import { vendorMappingHref } from "@/lib/vendor-mapping-url";
import {
  filterVendorMappingCategories,
  resolveEffectiveVendorMappingCategory,
  shouldShowVendorMappingCategoryDetail,
  vendorMappingCategoryPanelEmptyState,
} from "@/lib/vendor-mapping-category-filter";
import { useToast } from "@/components/app-toast";
import { AppPageSkeleton } from "@/components/page-skeleton";

type TaxonomyContact = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  isPrimary: boolean;
};

type TaxonomyVendor = {
  vendorId: string;
  vendorName: string;
  vendorCategoryId: string;
  active: boolean;
  phone: string;
  email: string;
  contacts: TaxonomyContact[];
};

type TaxonomySubcategory = {
  subcategory: string;
  fromCatalog: boolean;
  fromAdmin?: boolean;
  vendorCount: number;
  vendors: TaxonomyVendor[];
};

type TaxonomyCategory = {
  category: string;
  subcategoryCount: number;
  vendorCount: number;
  subcategories: TaxonomySubcategory[];
};

type VendorListItem = {
  id: string;
  name: string;
  phone: string;
  email: string;
  active: boolean;
  categories: Array<{
    id?: string;
    category: string;
    subcategory: string;
    keywords: string[];
  }>;
  contacts: Array<{
    id?: string;
    name: string;
    email: string;
    phone: string;
    role: string;
    isPrimary: boolean;
    vendorCategoryId?: string | null;
    category?: string;
    subcategory?: string;
  }>;
  productHistory?: Array<{
    id?: string;
    productKey: string;
    lastPrice: number;
    lastQuotedAt: string;
    sourceRfqId?: string | null;
  }>;
};

type MapPoc = {
  name: string;
  email: string;
  phone: string;
  role: string;
};

type MapForm = {
  mode: "existing" | "new";
  /** Selected existing vendors to map in one save. */
  vendorIds: string[];
  /** POCs keyed by vendor id (existing mode). */
  vendorContacts: Record<string, MapPoc[]>;
  name: string;
  phone: string;
  email: string;
  /** POCs for new-vendor mode. */
  contacts: MapPoc[];
  keywords: string;
};

type CategoryAssignForm = {
  category: string;
  subcategories: string[];
  /** Category-only map (no subcategory), used by CABLE, TFT, and Misc. */
  categoryLevel: boolean;
  /** Keywords keyed by subcategory name. */
  subcategoryKeywords: Record<string, string>;
  contacts: MapPoc[];
};

const emptyPoc = (): MapPoc => ({
  name: "",
  email: "",
  phone: "",
  role: "",
});

const emptyMapForm = (): MapForm => ({
  mode: "existing",
  vendorIds: [],
  vendorContacts: {},
  name: "",
  phone: "",
  email: "",
  contacts: [emptyPoc()],
  keywords: "",
});

function normalizeMapContacts(contacts: MapPoc[]) {
  return contacts
    .map((contact) => ({
      name: contact.name.trim(),
      email: contact.email.trim(),
      phone: contact.phone.trim(),
      role: contact.role.trim() || "Department POC",
    }))
    .filter((contact) => contact.name || contact.email || contact.phone);
}

function seedVendorMapContacts(vendor: VendorListItem): MapPoc[] {
  const companyContacts = (vendor.contacts || []).filter(
    (contact) => !contact.vendorCategoryId
  );
  if (companyContacts.length > 0) {
    return companyContacts.map((contact) => ({
      name: contact.name || "",
      email: contact.email || "",
      phone: contact.phone || "",
      role: contact.role || "",
    }));
  }
  return [
    {
      name: vendor.name || "",
      email: vendor.email || "",
      phone: vendor.phone || "",
      role: "",
    },
  ];
}

const emptyCategoryAssignForm = (): CategoryAssignForm => ({
  category: PRODUCT_CATEGORIES[0],
  subcategories: [],
  categoryLevel: false,
  subcategoryKeywords: {},
  contacts: [emptyPoc()],
});

/** Prefill Assign with this vendor's existing maps under a category. */
function assignFormFromVendor(
  vendor: VendorListItem | null | undefined,
  category: string
): CategoryAssignForm {
  const mapped = (vendor?.categories || []).filter(
    (row) => row.category === category
  );
  const subcategories: string[] = [];
  const subcategoryKeywords: Record<string, string> = {};
  let categoryLevel = false;
  for (const row of mapped) {
    const subcategory = row.subcategory || "";
    if (!subcategory) {
      categoryLevel = true;
      subcategoryKeywords[""] = (row.keywords || []).join(", ");
      continue;
    }
    if (!subcategories.includes(subcategory)) {
      subcategories.push(subcategory);
    }
    subcategoryKeywords[subcategory] = (row.keywords || []).join(", ");
  }
  return {
    category,
    subcategories,
    categoryLevel,
    subcategoryKeywords,
    contacts: [emptyPoc()],
  };
}

function parseKeywordInput(value: string) {
  return value
    .split(/[|,;]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function MappingPanel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-light-green/25 bg-white/80 shadow-[0_8px_28px_rgba(11,43,38,0.06)] backdrop-blur-sm ${className}`}
    >
      {children}
    </div>
  );
}

function MappingEmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-light-green/40 bg-background/50 px-4 py-8 text-center text-sm text-mid-green">
      {children}
    </div>
  );
}

function pocKey(contact: {
  name?: string;
  email?: string;
  phone?: string;
  id?: string;
}) {
  if (contact.id) return `id:${contact.id}`;
  return `${(contact.email || "").toLowerCase()}|${contact.phone || ""}|${(
    contact.name || ""
  ).toLowerCase()}`;
}

function apiError(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const fieldErrors = (value as { fieldErrors?: Record<string, string[]> }).fieldErrors;
    if (fieldErrors) return Object.values(fieldErrors).flat().join("; ");
  }
  return "Request failed";
}

function AdminVendorsPageInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const initialVendorId = searchParams.get("vendorId") || "";
  const initialTab =
    searchParams.get("tab") === "vendor" || initialVendorId
      ? "vendor"
      : "category";

  const [tab, setTab] = useState<"category" | "vendor">(initialTab);
  const [taxonomy, setTaxonomy] = useState<TaxonomyCategory[]>([]);
  const [vendors, setVendors] = useState<VendorListItem[]>([]);
  const [mapSearchResults, setMapSearchResults] = useState<VendorListItem[]>([]);
  const [loading, setLoading] = useState(initialTab === "category");
  const [vendorSearching, setVendorSearching] = useState(false);
  const [mapSearching, setMapSearching] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>(
    PRODUCT_CATEGORIES[0]
  );
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(
    null
  );
  const [newSubcategory, setNewSubcategory] = useState("");
  const [addingSubcategory, setAddingSubcategory] = useState(false);
  const [categoryQuery, setCategoryQuery] = useState("");
  const [categoryListFilter, setCategoryListFilter] = useState<
    "all" | "unmapped" | "no-subcategory" | "gap"
  >("all");
  const [vendorQuery, setVendorQuery] = useState("");
  const [vendorMapFilter, setVendorMapFilter] = useState<
    "all" | "mapped" | "unmapped" | "no-poc"
  >("all");
  const [vendorPage, setVendorPage] = useState(1);
  const [vendorTotal, setVendorTotal] = useState(0);
  const [selectedVendorId, setSelectedVendorId] = useState(initialVendorId);
  const selectedVendorIdRef = useRef(selectedVendorId);
  selectedVendorIdRef.current = selectedVendorId;
  const vendorListRequestIdRef = useRef(0);
  const vendorListAbortRef = useRef<AbortController | null>(null);
  const syncVendorMappingUrl = useCallback(
    (next: { tab: "category" | "vendor"; vendorId?: string }) => {
      const href = vendorMappingHref(pathname, searchParams, {
        ...next,
        preserveVendorId: selectedVendorIdRef.current,
      });
      router.replace(href, { scroll: false });
    },
    [pathname, router, searchParams]
  );
  const [selectedVendor, setSelectedVendor] = useState<VendorListItem | null>(
    null
  );
  const [selectedVendorLoading, setSelectedVendorLoading] = useState(
    Boolean(initialVendorId)
  );
  /** Vendor ids whose detail payload (keywords + contacts) has been loaded. */
  const vendorDetailReadyIdsRef = useRef<Set<string>>(new Set());

  const [mapOpen, setMapOpen] = useState(false);
  const [mapForm, setMapForm] = useState<MapForm>(emptyMapForm);
  const [mapSaving, setMapSaving] = useState(false);
  const [mapVendorSearch, setMapVendorSearch] = useState("");
  const [mapSearchOpen, setMapSearchOpen] = useState(false);
  const [mapSelectedVendors, setMapSelectedVendors] = useState<VendorListItem[]>(
    []
  );
  const [mapVendorLoading, setMapVendorLoading] = useState(false);
  const [mapNewVendorValidation, setMapNewVendorValidation] = useState<
    ReturnType<typeof validateNewVendorMapForm> | null
  >(null);

  const [subcategoryVendors, setSubcategoryVendors] = useState<
    TaxonomyVendor[]
  >([]);
  const [subcategoryVendorsLoading, setSubcategoryVendorsLoading] =
    useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [companyPocsOpen, setCompanyPocsOpen] = useState(false);

  useDismissOnEscape(companyPocsOpen, () => setCompanyPocsOpen(false));
  useDismissOnEscape(mapOpen && selectedSubcategory != null && !mapSaving, () =>
    setMapOpen(false)
  );
  const [assignForm, setAssignForm] = useState<CategoryAssignForm>(
    emptyCategoryAssignForm()
  );
  const [assignSaving, setAssignSaving] = useState(false);

  const closeAssignCategoryModal = useCallback(() => {
    if (assignSaving) return;
    setAssignOpen(false);
  }, [assignSaving]);

  useDismissOnEscape(
    assignCategoryModalEscapeActive(assignOpen, assignSaving),
    closeAssignCategoryModal
  );
  const [assignCustomSubcategory, setAssignCustomSubcategory] = useState("");
  const [assignCustomKeywords, setAssignCustomKeywords] = useState("");
  const [assignAddingSubcategory, setAssignAddingSubcategory] = useState(false);
  const [assignRemovingSubcategory, setAssignRemovingSubcategory] = useState<
    string | null
  >(null);
  const [availablePocs, setAvailablePocs] = useState<
    VendorListItem["contacts"]
  >([]);
  const [availablePocsLoading, setAvailablePocsLoading] = useState(false);

  const filteredCategories = useMemo(
    () =>
      filterVendorMappingCategories(
        taxonomy,
        categoryQuery,
        categoryListFilter
      ),
    [taxonomy, categoryQuery, categoryListFilter]
  );

  const effectiveCategory = useMemo(
    () =>
      resolveEffectiveVendorMappingCategory(
        filteredCategories,
        selectedCategory
      ),
    [filteredCategories, selectedCategory]
  );

  const activeCategory = effectiveCategory ?? selectedCategory;

  const upsertVendorLocal = useCallback((vendor: VendorListItem) => {
    vendorDetailReadyIdsRef.current.add(vendor.id);
    setVendors((current) => {
      const index = current.findIndex((row) => row.id === vendor.id);
      if (index < 0) return [vendor, ...current].slice(0, 80);
      const next = [...current];
      next[index] = vendor;
      return next;
    });
    setSelectedVendor((current) =>
      current?.id === vendor.id ? vendor : current
    );
  }, []);

  const applyVendorMappingLocal = useCallback(
    (payload: {
      category: string;
      subcategory: string;
      vendor: VendorListItem;
      mapping: {
        vendorId: string;
        vendorName: string;
        vendorCategoryId: string;
        active: boolean;
        phone: string;
        email: string;
        contacts: TaxonomyContact[];
      };
    }) => {
      const { category, subcategory, vendor, mapping } = payload;
      const vendorEntry: TaxonomyVendor = {
        vendorId: mapping.vendorId,
        vendorName: mapping.vendorName,
        vendorCategoryId: mapping.vendorCategoryId,
        active: mapping.active,
        phone: mapping.phone,
        email: mapping.email,
        contacts: mapping.contacts,
      };
      upsertVendorLocal(vendor);
      setTaxonomy((current) => {
        const next = current.map((row) => ({
          ...row,
          subcategories: row.subcategories.map((sub) => ({
            ...sub,
            vendors: [...sub.vendors],
          })),
        }));
        let categoryRow = next.find((row) => row.category === category);
        if (!categoryRow) {
          categoryRow = {
            category,
            subcategoryCount: 0,
            vendorCount: 0,
            subcategories: [],
          };
          next.push(categoryRow);
          next.sort((a, b) => a.category.localeCompare(b.category));
        }
        let subRow = categoryRow.subcategories.find(
          (sub) => sub.subcategory === subcategory
        );
        if (!subRow) {
          subRow = {
            subcategory,
            fromCatalog: false,
            fromAdmin: true,
            vendorCount: 0,
            vendors: [],
          };
          categoryRow.subcategories.push(subRow);
          categoryRow.subcategories.sort((a, b) =>
            a.subcategory.localeCompare(b.subcategory)
          );
        }
        const existingIndex = subRow.vendors.findIndex(
          (row) => row.vendorId === mapping.vendorId
        );
        const isNewToSubcategory = existingIndex < 0;
        if (existingIndex >= 0) subRow.vendors[existingIndex] = vendorEntry;
        else subRow.vendors.push(vendorEntry);
        if (isNewToSubcategory) subRow.vendorCount += 1;
        subRow.vendorCount = Math.max(subRow.vendorCount, subRow.vendors.length);
        categoryRow.subcategoryCount = countNamedSubcategoryRows(
          categoryRow.subcategories
        );
        const alreadyInCategory =
          categoryRow.subcategories.some(
            (sub) =>
              sub.subcategory !== subcategory &&
              sub.vendors.some((row) => row.vendorId === mapping.vendorId)
          ) ||
          vendorHasCategoryMapping(vendor.categories, category, {
            excludeSubcategory: subcategory,
          });
        if (isNewToSubcategory) {
          categoryRow.vendorCount = nextDistinctVendorCountAfterMap(
            categoryRow.vendorCount,
            alreadyInCategory
          );
        }
        return [...next];
      });
      setSubcategoryVendors((current) => {
        if (
          activeCategory !== category ||
          selectedSubcategory !== subcategory
        ) {
          return current;
        }
        const existingIndex = current.findIndex(
          (row) => row.vendorId === mapping.vendorId
        );
        if (existingIndex >= 0) {
          const next = [...current];
          next[existingIndex] = vendorEntry;
          return next;
        }
        return [...current, vendorEntry];
      });
    },
    [activeCategory, selectedSubcategory, upsertVendorLocal]
  );

  const loadTaxonomy = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const response = await fetch("/api/admin/taxonomy");
        const taxonomyData = await response.json();
        const categories = Array.isArray(taxonomyData.categories)
          ? (taxonomyData.categories as TaxonomyCategory[])
          : [];
        setTaxonomy(categories);
        if (categories.length > 0) {
          setSelectedCategory((current) =>
            categories.some((row) => row.category === current)
              ? current
              : categories[0].category
          );
        }
      } catch {
        if (!silent) toast("Could not load taxonomy", "error");
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    // Skip blocking spinner on By vendor; taxonomy still prefetches in background.
    void loadTaxonomy(initialTab !== "category");
  }, [loadTaxonomy]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setTab(initialTab);
    if (initialVendorId) {
      setSelectedVendorId(initialVendorId);
    }
  }, [initialTab, initialVendorId]);

  useEffect(() => {
    if (!selectedVendorId) {
      setSelectedVendor(null);
      setSelectedVendorLoading(false);
      return;
    }
    const cached = vendors.find((vendor) => vendor.id === selectedVendorId);
    const cachedIsDetailReady =
      Boolean(cached) && vendorDetailReadyIdsRef.current.has(selectedVendorId);
    // Never paint the sidebar's light list stub (empty contacts/keywords) into
    // the detail pane — that flashes "0 POCs" / "—" before the real payload.
    setSelectedVendor((current) => {
      if (current?.id === selectedVendorId) return current;
      if (cachedIsDetailReady && cached) return cached;
      return null;
    });
    setSelectedVendorLoading(true);
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/vendors/${selectedVendorId}`, {
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok || cancelled) return;
        const vendor = data as VendorListItem;
        if (!cancelled) {
          setSelectedVendor(vendor);
          upsertVendorLocal(vendor);
        }
      } catch {
        // keep cached vendor if present
      } finally {
        if (!cancelled) setSelectedVendorLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedVendorId, upsertVendorLocal]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSubcategoryVendors = useCallback(
    async (category: string, subcategory: string) => {
      setSubcategoryVendorsLoading(true);
      try {
        const params = new URLSearchParams({
          category,
          subcategory,
        });
        const response = await fetch(
          `/api/admin/taxonomy/vendors?${params.toString()}`
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          setSubcategoryVendors([]);
          return;
        }
        setSubcategoryVendors(
          Array.isArray(data?.vendors) ? (data.vendors as TaxonomyVendor[]) : []
        );
      } catch {
        setSubcategoryVendors([]);
      } finally {
        setSubcategoryVendorsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (tab !== "vendor") return;
    const q = vendorQuery.trim();
    const handle = window.setTimeout(() => {
      const requestId = ++vendorListRequestIdRef.current;
      vendorListAbortRef.current?.abort();
      const ac = new AbortController();
      vendorListAbortRef.current = ac;
      void (async () => {
        setVendorSearching(true);
        try {
          const params = new URLSearchParams({
            light: "1",
            page: String(vendorPage),
            pageSize: "25",
          });
          if (q) params.set("q", q);
          if (vendorMapFilter === "mapped") params.set("mapped", "yes");
          if (vendorMapFilter === "unmapped") params.set("mapped", "no");
          if (vendorMapFilter === "no-poc") params.set("poc", "no");
          const response = await fetch(`/api/vendors?${params}`, {
            cache: "no-store",
            signal: ac.signal,
          });
          const data = await response.json();
          if (!vendorMappingListLoadSettles(requestId, vendorListRequestIdRef.current)) {
            return;
          }
          const lightRows = Array.isArray(data)
            ? (data as VendorListItem[])
            : Array.isArray(data?.items)
              ? (data.items as VendorListItem[])
              : [];
          setVendorTotal(
            typeof data?.total === "number" ? data.total : lightRows.length
          );
          if (q && lightRows.length === 0 && !selectedVendorIdRef.current) {
            setSelectedVendorId("");
            setSelectedVendor(null);
          }
          // Keep previously loaded detail (keywords/POCs) when the light list
          // refresh would otherwise wipe them back to empty stubs.
          setVendors((previous) => {
            const previousById = new Map(
              previous.map((vendor) => [vendor.id, vendor])
            );
            return lightRows.map((row) => {
              if (!vendorDetailReadyIdsRef.current.has(row.id)) return row;
              const ready = previousById.get(row.id);
              if (!ready) return row;
              return {
                ...ready,
                name: row.name,
                phone: row.phone,
                email: row.email,
                active: row.active,
              };
            });
          });
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          if (!vendorMappingListLoadSettles(requestId, vendorListRequestIdRef.current)) {
            return;
          }
          toast("Vendor search failed", "error");
        } finally {
          if (vendorMappingListLoadSettles(requestId, vendorListRequestIdRef.current)) {
            setVendorSearching(false);
          }
        }
      })();
    }, q ? 250 : 0);
    return () => {
      window.clearTimeout(handle);
      vendorListAbortRef.current?.abort();
    };
  }, [tab, vendorQuery, vendorPage, vendorMapFilter, toast]);

  useEffect(() => {
    if (!mapSearchOpen) return;
    const q = mapVendorSearch.trim();
    if (q.length < 1) {
      setMapSearchResults([]);
      setMapSearching(false);
      return;
    }
    const handle = window.setTimeout(() => {
      void (async () => {
        setMapSearching(true);
        try {
          const params = new URLSearchParams({
            light: "1",
            limit: "30",
            q,
          });
          const response = await fetch(`/api/vendors?${params}`);
          const data = await response.json();
          setMapSearchResults(Array.isArray(data) ? data : []);
        } catch {
          toast("Vendor search failed", "error");
        } finally {
          setMapSearching(false);
        }
      })();
    }, 220);
    return () => window.clearTimeout(handle);
  }, [mapSearchOpen, mapVendorSearch, toast]);

  const categoryRow = useMemo(
    () =>
      taxonomy.find((row) => row.category === effectiveCategory) || null,
    [taxonomy, effectiveCategory]
  );

  const subcategoryRows = useMemo(() => {
    const fromApi = categoryRow?.subcategories || [];
    return [...fromApi].sort((a, b) => {
      if (!a.subcategory) return 1;
      if (!b.subcategory) return -1;
      return a.subcategory.localeCompare(b.subcategory);
    });
  }, [categoryRow]);

  const selectedSubRow = useMemo(
    () =>
      subcategoryRows.find((row) => row.subcategory === selectedSubcategory) ||
      null,
    [subcategoryRows, selectedSubcategory]
  );

  useEffect(() => {
    if (tab !== "category" || selectedSubcategory == null || !effectiveCategory) {
      setSubcategoryVendors([]);
      setSubcategoryVendorsLoading(false);
      return;
    }
    void loadSubcategoryVendors(effectiveCategory, selectedSubcategory);
  }, [
    tab,
    effectiveCategory,
    selectedSubcategory,
    loadSubcategoryVendors,
  ]);

  const showCategoryDetail = useMemo(
    () =>
      effectiveCategory != null &&
      filteredCategories.some((row) => row.category === effectiveCategory),
    [effectiveCategory, filteredCategories]
  );

  const categoryPanelEmptyState = useMemo(
    () => vendorMappingCategoryPanelEmptyState(filteredCategories),
    [filteredCategories]
  );

  const taxonomyStats = useMemo(
    () => summarizeTaxonomyCoverage(taxonomy),
    [taxonomy]
  );

  const filteredVendors = vendors;

  const subcategoryOptionsForAssign = useMemo(() => {
    const category = assignForm.category;
    const row = taxonomy.find((item) => item.category === category);
    const fromApi = (row?.subcategories || []).map((sub) => sub.subcategory);
    const selectedExtra = assignForm.subcategories.filter(
      (sub) => sub && !fromApi.includes(sub)
    );
    return [...new Set([...fromApi.filter(Boolean), ...selectedExtra])].sort(
      (a, b) => a.localeCompare(b)
    );
  }, [taxonomy, assignForm.category, assignForm.subcategories]);

  const assignSaveState = useMemo(() => {
    const existing = (selectedVendor?.categories || []).filter(
      (row) => row.category === assignForm.category
    );
    const existingNamed = existing
      .map((row) => row.subcategory || "")
      .filter(Boolean);
    const existingLevel = existing.some((row) => !row.subcategory);
    const unlinking =
      existingNamed.filter((sub) => !assignForm.subcategories.includes(sub))
        .length + (existingLevel && !assignForm.categoryLevel ? 1 : 0);
    return {
      unlinking,
      label: assignMappingSaveLabel({
        saving: assignSaving,
        selectedSubcategories: assignForm.subcategories.length,
        categoryLevelSelected: assignForm.categoryLevel,
        unlinking,
      }),
      help: assignMappingHelp({
        selectedSubcategories: assignForm.subcategories.length,
        categoryLevelSelected: assignForm.categoryLevel,
        unlinking,
        categoryHasNamedSubs: subcategoryOptionsForAssign.length > 0,
      }),
      disabled:
        assignForm.subcategories.length === 0 &&
        !assignForm.categoryLevel &&
        unlinking === 0,
    };
  }, [
    assignForm.category,
    assignForm.categoryLevel,
    assignForm.subcategories,
    assignSaving,
    selectedVendor,
    subcategoryOptionsForAssign.length,
  ]);

  useEffect(() => {
    if (!assignOpen || !selectedVendorId || assignForm.subcategories.length === 0) {
      setAvailablePocs([]);
      setAvailablePocsLoading(false);
      return;
    }
    let cancelled = false;
    setAvailablePocsLoading(true);
    void (async () => {
      try {
        const response = await fetch(
          `/api/vendors/${selectedVendorId}?light=1`
        );
        const data = await response.json().catch(() => null);
        if (cancelled) return;
        if (!response.ok || !data) {
          setAvailablePocs([]);
          setAvailablePocsLoading(false);
          return;
        }
        const vendor = data as VendorListItem;
        const selected = new Set(
          assignForm.subcategories.map((sub) => sub.trim().toLowerCase())
        );
        const contacts = (vendor.contacts || []).filter((contact) => {
          if (!contact.vendorCategoryId) return false;
          if (
            (contact.category || "").trim().toLowerCase() !==
            assignForm.category.trim().toLowerCase()
          ) {
            return false;
          }
          return selected.has((contact.subcategory || "").trim().toLowerCase());
        });
        setAvailablePocs(contacts);
      } catch {
        if (!cancelled) setAvailablePocs([]);
      } finally {
        if (!cancelled) setAvailablePocsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    assignOpen,
    selectedVendorId,
    assignForm.category,
    assignForm.subcategories,
  ]);

  const mapVendorMatches = mapSearchResults;

  const newVendorMapHasRequiredFields = hasNewVendorMapRequiredFields({
    name: mapForm.name,
  });

  function openMapModal(subcategory: string) {
    setSelectedSubcategory(subcategory);
    setMapForm(emptyMapForm());
    setMapNewVendorValidation(null);
    setMapVendorSearch("");
    setMapSearchOpen(true);
    setMapSelectedVendors([]);
    setMapOpen(true);
  }

  function removeMapSelectedVendor(vendorId: string) {
    setMapSelectedVendors((current) =>
      current.filter((vendor) => vendor.id !== vendorId)
    );
    setMapForm((current) => {
      const nextContacts = { ...current.vendorContacts };
      delete nextContacts[vendorId];
      return {
        ...current,
        vendorIds: current.vendorIds.filter((id) => id !== vendorId),
        vendorContacts: nextContacts,
      };
    });
  }

  async function selectExistingVendor(vendorId: string) {
    if (mapForm.vendorIds.includes(vendorId)) {
      removeMapSelectedVendor(vendorId);
      return;
    }
    const alreadyMapped = subcategoryVendors.some(
      (vendor) => vendor.vendorId === vendorId
    );
    if (alreadyMapped) {
      toast("Vendor is already mapped to this subcategory", "error");
      return;
    }
    setMapVendorLoading(true);
    try {
      const response = await fetch(`/api/vendors/${vendorId}?light=1`);
      const data = await response.json();
      if (!response.ok) {
        toast(apiError(data.error) || "Could not load vendor details", "error");
        setMapVendorLoading(false);
        return;
      }
      const vendor = data as VendorListItem;
      const seeded = seedVendorMapContacts(vendor);
      setMapSelectedVendors((current) => {
        if (current.some((row) => row.id === vendor.id)) return current;
        return [...current, vendor];
      });
      setMapForm((current) => ({
        ...current,
        mode: "existing",
        vendorIds: current.vendorIds.includes(vendor.id)
          ? current.vendorIds
          : [...current.vendorIds, vendor.id],
        vendorContacts: {
          ...current.vendorContacts,
          [vendor.id]: current.vendorContacts[vendor.id] || seeded,
        },
      }));
      setMapVendorSearch("");
      setMapSearchOpen(true);
    } catch {
      toast("Could not load vendor details", "error");
    }
    setMapVendorLoading(false);
  }

  function updateMapPoc(index: number, patch: Partial<MapPoc>) {
    setMapForm((current) => ({
      ...current,
      contacts: current.contacts.map((contact, contactIndex) =>
        contactIndex === index ? { ...contact, ...patch } : contact
      ),
    }));
  }

  function updateMapVendorPoc(
    vendorId: string,
    index: number,
    patch: Partial<MapPoc>
  ) {
    setMapForm((current) => {
      const rows = current.vendorContacts[vendorId] || [emptyPoc()];
      return {
        ...current,
        vendorContacts: {
          ...current.vendorContacts,
          [vendorId]: rows.map((contact, contactIndex) =>
            contactIndex === index ? { ...contact, ...patch } : contact
          ),
        },
      };
    });
  }

  function addMapVendorPoc(vendorId: string) {
    setMapForm((current) => {
      const rows = current.vendorContacts[vendorId] || [emptyPoc()];
      return {
        ...current,
        vendorContacts: {
          ...current.vendorContacts,
          [vendorId]: [...rows, emptyPoc()],
        },
      };
    });
  }

  function removeMapVendorPoc(vendorId: string, index: number) {
    setMapForm((current) => {
      const rows = current.vendorContacts[vendorId] || [emptyPoc()];
      const next =
        rows.length > 1
          ? rows.filter((_, contactIndex) => contactIndex !== index)
          : [emptyPoc()];
      return {
        ...current,
        vendorContacts: {
          ...current.vendorContacts,
          [vendorId]: next,
        },
      };
    });
  }

  function updateAssignPoc(index: number, patch: Partial<MapPoc>) {
    setAssignForm((current) => ({
      ...current,
      contacts: current.contacts.map((contact, contactIndex) =>
        contactIndex === index ? { ...contact, ...patch } : contact
      ),
    }));
  }

  function upsertTaxonomySubcategoryLocal(
    category: string,
    subcategory: string
  ) {
    setTaxonomy((current) => {
      const next = current.map((row) => ({
        ...row,
        subcategories: [...row.subcategories],
      }));
      let categoryRow = next.find((row) => row.category === category);
      if (!categoryRow) {
        categoryRow = {
          category,
          subcategoryCount: 0,
          vendorCount: 0,
          subcategories: [],
        };
        next.push(categoryRow);
        next.sort((a, b) => a.category.localeCompare(b.category));
      }
      if (
        !categoryRow.subcategories.some((sub) => sub.subcategory === subcategory)
      ) {
        categoryRow.subcategories.push({
          subcategory,
          fromCatalog: false,
          fromAdmin: true,
          vendorCount: 0,
          vendors: [],
        });
        categoryRow.subcategories.sort((a, b) =>
          a.subcategory.localeCompare(b.subcategory)
        );
        categoryRow.subcategoryCount = countNamedSubcategoryRows(
          categoryRow.subcategories
        );
      }
      return [...next];
    });
  }

  function toggleAssignSubcategory(subcategory: string) {
    setAssignForm((current) => {
      const exists = current.subcategories.includes(subcategory);
      if (exists) {
        const nextKeywords = { ...current.subcategoryKeywords };
        delete nextKeywords[subcategory];
        return {
          ...current,
          subcategories: current.subcategories.filter(
            (value) => value !== subcategory
          ),
          subcategoryKeywords: nextKeywords,
        };
      }
      return {
        ...current,
        subcategories: [...current.subcategories, subcategory],
        subcategoryKeywords: {
          ...current.subcategoryKeywords,
          [subcategory]: current.subcategoryKeywords[subcategory] || "",
        },
      };
    });
  }

  function updateAssignSubcategoryKeywords(
    subcategory: string,
    keywords: string
  ) {
    setAssignForm((current) => ({
      ...current,
      subcategoryKeywords: {
        ...current.subcategoryKeywords,
        [subcategory]: keywords,
      },
    }));
  }

  function assignContactsPayload() {
    return assignForm.contacts
      .map((contact) => ({
        name: contact.name.trim(),
        email: contact.email.trim(),
        phone: contact.phone.trim(),
        role: contact.role.trim() || "Category POC",
      }))
      .filter((contact) => contact.name || contact.email || contact.phone);
  }

  async function persistVendorSubcategoryMapping(input: {
    category: string;
    subcategory: string;
    keywords: string[];
    contacts?: ReturnType<typeof assignContactsPayload>;
  }) {
    if (!selectedVendorId) {
      throw new Error("Select a vendor first");
    }
    const response = await fetch("/api/admin/vendor-maps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vendorId: selectedVendorId,
        category: input.category,
        subcategory: input.subcategory,
        keywords: input.keywords,
        contacts: input.contacts ?? [],
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(apiError(data.error) || "Could not save mapping");
    }
    if (data.vendor && data.mapping) {
      applyVendorMappingLocal({
        category: data.category || input.category,
        subcategory: data.subcategory ?? input.subcategory,
        vendor: data.vendor as VendorListItem,
        mapping: data.mapping,
      });
    }
    return data;
  }

  async function addCustomAssignSubcategory() {
    const value = assignCustomSubcategory.trim();
    if (!value || assignAddingSubcategory) return;
    if (!selectedVendorId) {
      toast("Select a vendor first", "error");
      return;
    }
    const category = assignForm.category;
    const keywordsText = assignCustomKeywords.trim();
    const keywords = parseKeywordInput(keywordsText);
    setAssignAddingSubcategory(true);
    try {
      const taxonomyResponse = await fetch("/api/admin/taxonomy/subcategory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, subcategory: value }),
      });
      const taxonomyData = await taxonomyResponse.json().catch(() => ({}));
      if (!taxonomyResponse.ok) {
        toast(
          apiError(taxonomyData.error) || "Could not save subcategory",
          "error"
        );
        return;
      }

      await persistVendorSubcategoryMapping({
        category,
        subcategory: value,
        keywords,
        contacts: assignContactsPayload(),
      });

      upsertTaxonomySubcategoryLocal(category, value);
      setAssignForm((current) => ({
        ...current,
        subcategories: current.subcategories.includes(value)
          ? current.subcategories
          : [...current.subcategories, value],
        subcategoryKeywords: {
          ...current.subcategoryKeywords,
          [value]:
            keywordsText || current.subcategoryKeywords[value] || "",
        },
      }));
      setAssignCustomSubcategory("");
      setAssignCustomKeywords("");
      await loadTaxonomy(true);
      toast(`Saved ${category} / ${value} for this vendor`);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not save subcategory",
        "error"
      );
    } finally {
      setAssignAddingSubcategory(false);
    }
  }

  async function readRemainingSubcategories(
    vendorId: string,
    category: string,
    unlinkedSubcategory: string
  ) {
    const dropUnlinked = (subs: string[]) =>
      subs.filter(
        (sub) => sub.toLowerCase() !== unlinkedSubcategory.trim().toLowerCase()
      );
    try {
      const vendorResponse = await fetch(`/api/vendors/${vendorId}`, {
        cache: "no-store",
      });
      const vendor = (await vendorResponse.json().catch(() => null)) as
        | VendorListItem
        | null;
      if (vendorResponse.ok && vendor?.id && Array.isArray(vendor.categories)) {
        upsertVendorLocal(vendor);
        if (selectedVendorId === vendorId) setSelectedVendor(vendor);
        return dropUnlinked(
          remainingCategorySubcategories(vendor.categories, category)
        );
      }
    } catch {
      // Fall through to the last detail payload, or leave the count unchanged.
    }
    const cached =
      (selectedVendor?.id === vendorId ? selectedVendor : null) ||
      vendors.find((row) => row.id === vendorId) ||
      null;
    if (!cached || !vendorDetailReadyIdsRef.current.has(vendorId)) return null;
    return dropUnlinked(
      remainingCategorySubcategories(cached.categories, category)
    );
  }

  async function removeAssignSubcategory(subcategory: string) {
    const category = assignForm.category;
    const label = subcategory || "(category-level)";
    if (!selectedVendorId) {
      toast("Select a vendor first", "error");
      return;
    }
    if (
      !confirm(
        `Unlink this vendor from "${label}" under ${category}? Other vendors stay mapped.`
      )
    ) {
      return;
    }
    setAssignRemovingSubcategory(subcategory);
    try {
      const response = await fetch("/api/admin/vendor-maps", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorId: selectedVendorId,
          category,
          subcategory,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(apiError(data.error) || "Could not unlink subcategory", "error");
        return;
      }
      setAssignForm((current) => {
        const nextKeywords = { ...current.subcategoryKeywords };
        delete nextKeywords[subcategory];
        return {
          ...current,
          categoryLevel: subcategory ? current.categoryLevel : false,
          subcategories: current.subcategories.filter(
            (value) => value !== subcategory
          ),
          subcategoryKeywords: nextKeywords,
        };
      });
      if (!data.deleted) {
        toast(`No mapping for ${label}`);
        return;
      }
      const vendorRemainingSubcategories = await readRemainingSubcategories(
        selectedVendorId,
        category,
        subcategory
      );
      setTaxonomy((current) =>
        applyTaxonomyUnlink(current, {
          category,
          subcategory,
          vendorId: selectedVendorId,
          vendorRemainingSubcategories,
        })
      );
      await loadTaxonomy(true);
      toast(`Unlinked vendor from ${label}`);
    } finally {
      setAssignRemovingSubcategory(null);
    }
  }

  function addAvailablePoc(contact: VendorListItem["contacts"][number]) {
    const next: MapPoc = {
      name: contact.name || "",
      email: contact.email || "",
      phone: contact.phone || "",
      role: contact.role || "Category POC",
    };
    setAssignForm((current) => {
      const already = current.contacts.some(
        (row) => pocKey(row) === pocKey(next)
      );
      if (already) return current;
      const blankOnly =
        current.contacts.length === 1 &&
        !current.contacts[0].name &&
        !current.contacts[0].email &&
        !current.contacts[0].phone;
      return {
        ...current,
        contacts: blankOnly ? [next] : [...current.contacts, next],
      };
    });
  }

  async function submitMap(event: FormEvent) {
    event.preventDefault();
    if (!activeCategory || selectedSubcategory == null) return;
    if (mapForm.mode === "existing" && mapForm.vendorIds.length === 0) {
      toast("Search and select at least one vendor", "error");
      return;
    }
    if (mapForm.mode === "new") {
      const validation = validateNewVendorMapForm({
        name: mapForm.name,
        email: mapForm.email,
      });
      if (!validation.valid) {
        setMapNewVendorValidation(validation);
        return;
      }
      setMapNewVendorValidation(null);
    }

    setMapSaving(true);
    const keywords = parseKeywordInput(mapForm.keywords);

    if (mapForm.mode === "new") {
      const contacts = normalizeMapContacts(mapForm.contacts);
      const response = await fetch("/api/admin/vendor-maps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendor: {
            name: mapForm.name,
            phone: mapForm.phone,
            email: mapForm.email,
          },
          category: activeCategory,
          subcategory: selectedSubcategory,
          keywords,
          contacts:
            contacts.length > 0
              ? contacts
              : [
                  {
                    name: mapForm.name.trim(),
                    email: mapForm.email.trim(),
                    phone: mapForm.phone.trim(),
                    role: "Department POC",
                  },
                ].filter(
                  (contact) => contact.name || contact.email || contact.phone
                ),
        }),
      });
      const data = await response.json();
      setMapSaving(false);
      if (!response.ok) {
        toast(apiError(data.error), "error");
        return;
      }
      setMapOpen(false);
      if (data.vendor && data.mapping) {
        applyVendorMappingLocal({
          category: data.category || activeCategory,
          subcategory: data.subcategory ?? selectedSubcategory,
          vendor: data.vendor as VendorListItem,
          mapping: data.mapping,
        });
      }
      await loadSubcategoryVendors(activeCategory, selectedSubcategory);
      toast(
        `Mapped ${data.vendor?.name || "vendor"} to ${activeCategory}` +
          (selectedSubcategory ? ` / ${selectedSubcategory}` : "")
      );
      return;
    }

    let saved = 0;
    let lastError = "";
    let lastName = "";
    for (const vendorId of mapForm.vendorIds) {
      const contacts = normalizeMapContacts(
        mapForm.vendorContacts[vendorId] || []
      );
      const response = await fetch("/api/admin/vendor-maps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorId,
          category: activeCategory,
          subcategory: selectedSubcategory,
          keywords,
          contacts,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        lastError = apiError(data.error) || "Could not save mapping";
        continue;
      }
      saved += 1;
      lastName = data.vendor?.name || lastName;
      if (data.vendor && data.mapping) {
        applyVendorMappingLocal({
          category: data.category || activeCategory,
          subcategory: data.subcategory ?? selectedSubcategory,
          vendor: data.vendor as VendorListItem,
          mapping: data.mapping,
        });
      }
    }

    setMapSaving(false);
    if (saved === 0) {
      toast(lastError || "Could not save mapping", "error");
      return;
    }
    setMapOpen(false);
    await loadSubcategoryVendors(activeCategory, selectedSubcategory);
    toast(
      saved === 1
        ? `Mapped ${lastName || "vendor"} to ${activeCategory}${
            selectedSubcategory ? ` / ${selectedSubcategory}` : ""
          }`
        : `Mapped ${saved} vendors to ${activeCategory}${
            selectedSubcategory ? ` / ${selectedSubcategory}` : ""
          }`
    );
    if (lastError && saved > 0) {
      toast(`Some mappings failed: ${lastError}`, "error");
    }
  }

  async function unlinkVendor(
    vendorId: string,
    category: string,
    subcategory: string
  ) {
    if (!confirm("Unlink this vendor from the subcategory?")) return;
    const response = await fetch("/api/admin/vendor-maps", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vendorId, category, subcategory }),
    });
    const data = await response.json();
    if (!response.ok) {
      toast(apiError(data.error), "error");
      return;
    }
    if (!data.deleted) {
      toast("No mapping to unlink");
      return;
    }

    const vendorRemainingSubcategories = await readRemainingSubcategories(
      vendorId,
      category,
      subcategory
    );
    setTaxonomy((current) =>
      applyTaxonomyUnlink(current, {
        category,
        subcategory,
        vendorId,
        vendorRemainingSubcategories,
      })
    );
    setSubcategoryVendors((current) =>
      current.filter((vendor) => vendor.vendorId !== vendorId)
    );
    await loadTaxonomy(true);
    toast("Vendor unlinked");
  }

  async function removeSubcategory(subcategory: string) {
    if (!canRemoveSubcategoryBucket(subcategory)) return;
    const label = subcategory;
    if (
      !confirm(
        `Remove subcategory "${label}" under ${activeCategory}? This unmaps all vendors from it.`
      )
    ) {
      return;
    }
    const response = await fetch("/api/admin/taxonomy/subcategory", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: activeCategory, subcategory }),
    });
    const data = await response.json();
    if (!response.ok) {
      toast(apiError(data.error), "error");
      return;
    }
    if (selectedSubcategory === subcategory) setSelectedSubcategory(null);
    setTaxonomy((current) =>
      current.map((row) => {
        if (row.category !== activeCategory) return row;
        const subcategories = row.subcategories.filter(
          (sub) => sub.subcategory !== subcategory
        );
        const vendorsLoaded = subcategories.some((sub) => sub.vendors.length > 0);
        return {
          ...row,
          subcategories,
          subcategoryCount: countNamedSubcategoryRows(subcategories),
          vendorCount: vendorsLoaded
            ? new Set(
                subcategories.flatMap((sub) =>
                  sub.vendors.map((vendor) => vendor.vendorId)
                )
              ).size
            : row.vendorCount,
        };
      })
    );
    toast(
      data.deleted || data.deletedAdmin
        ? `Removed subcategory ${label}`
        : `Cleared subcategory ${label}`
    );
  }

  async function addCustomSubcategory() {
    const value = newSubcategory.trim();
    if (!value || addingSubcategory) return;
    setAddingSubcategory(true);
    const response = await fetch("/api/admin/taxonomy/subcategory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: activeCategory,
        subcategory: value,
      }),
    });
    const data = await response.json();
    setAddingSubcategory(false);
    if (!response.ok) {
      toast(apiError(data.error) || "Could not save subcategory", "error");
      return;
    }
    setSelectedSubcategory(value);
    setNewSubcategory("");
    setTaxonomy((current) => {
      const next = current.map((row) => ({
        ...row,
        subcategories: [...row.subcategories],
      }));
      let categoryRow = next.find((row) => row.category === activeCategory);
      if (!categoryRow) {
        categoryRow = {
          category: activeCategory,
          subcategoryCount: 0,
          vendorCount: 0,
          subcategories: [],
        };
        next.push(categoryRow);
      }
      if (
        !categoryRow.subcategories.some((sub) => sub.subcategory === value)
      ) {
        categoryRow.subcategories.push({
          subcategory: value,
          fromCatalog: false,
          fromAdmin: true,
          vendorCount: 0,
          vendors: [],
        });
        categoryRow.subcategories.sort((a, b) =>
          a.subcategory.localeCompare(b.subcategory)
        );
        categoryRow.subcategoryCount = countNamedSubcategoryRows(
          categoryRow.subcategories
        );
      }
      return [...next];
    });
    toast(`Saved subcategory “${value}” under ${activeCategory}`);
  }

  async function submitCategoryAssign(event: FormEvent) {
    event.preventDefault();
    if (!selectedVendorId) return;
    const subcategories = [
      ...new Set(assignForm.subcategories.map((s) => s.trim()).filter(Boolean)),
    ];
    const existingSubs = [
      ...new Set(
        (selectedVendor?.categories || [])
          .filter((row) => row.category === assignForm.category)
          .map((row) => row.subcategory || "")
      ),
    ];
    const toUnlink = existingSubs.filter((subcategory) => {
      if (!subcategory) return !assignForm.categoryLevel;
      return !subcategories.includes(subcategory);
    });
    if (
      subcategories.length === 0 &&
      !assignForm.categoryLevel &&
      toUnlink.length === 0
    ) {
      toast("Select a subcategory, or map the category itself", "error");
      return;
    }
    setAssignSaving(true);
    const contacts = assignContactsPayload();

    let lastError = "";
    let saved = 0;
    let unlinked = 0;

    for (const subcategory of toUnlink) {
      try {
        const response = await fetch("/api/admin/vendor-maps", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            vendorId: selectedVendorId,
            category: assignForm.category,
            subcategory,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          lastError = apiError(data.error) || "Could not unlink subcategory";
          continue;
        }
        if (data.deleted) unlinked += 1;
      } catch (err) {
        lastError =
          err instanceof Error ? err.message : "Could not unlink subcategory";
      }
    }

    if (assignForm.categoryLevel) {
      try {
        await persistVendorSubcategoryMapping({
          category: assignForm.category,
          subcategory: "",
          keywords: parseKeywordInput(assignForm.subcategoryKeywords[""] || ""),
          contacts,
        });
        saved += 1;
      } catch (err) {
        lastError =
          err instanceof Error ? err.message : "Could not save category mapping";
      }
    }

    for (const subcategory of subcategories) {
      try {
        // Ensure taxonomy label exists before mapping.
        const taxonomyResponse = await fetch(
          "/api/admin/taxonomy/subcategory",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              category: assignForm.category,
              subcategory,
            }),
          }
        );
        if (!taxonomyResponse.ok) {
          const taxonomyData = await taxonomyResponse.json().catch(() => ({}));
          lastError =
            apiError(taxonomyData.error) || "Could not save subcategory";
          continue;
        }

        await persistVendorSubcategoryMapping({
          category: assignForm.category,
          subcategory,
          keywords: parseKeywordInput(
            assignForm.subcategoryKeywords[subcategory] || ""
          ),
          contacts,
        });
        saved += 1;
      } catch (err) {
        lastError =
          err instanceof Error ? err.message : "Could not save mapping";
      }
    }

    setAssignSaving(false);
    if (saved === 0 && unlinked === 0) {
      toast(lastError || "Could not save mapping", "error");
      return;
    }
    await loadTaxonomy(true);
    if (selectedVendorId) {
      const vendorResponse = await fetch(`/api/vendors/${selectedVendorId}`, {
        cache: "no-store",
      });
      const vendor = await vendorResponse.json().catch(() => null);
      if (vendor?.id) {
        setSelectedVendor(vendor);
        upsertVendorLocal(vendor);
      }
    }
    setAssignOpen(false);
    const parts: string[] = [];
    if (saved === 1 && assignForm.categoryLevel && subcategories.length === 0) {
      parts.push(`Mapped ${assignForm.category} at category level`);
    } else if (saved === 1) {
      parts.push(`Mapped ${assignForm.category} / ${subcategories[0]}`);
    } else if (saved > 1) {
      parts.push(`Mapped ${assignForm.category} to ${saved} mappings`);
    }
    if (unlinked > 0) {
      parts.push(`unlinked ${unlinked}`);
    }
    toast(parts.join(" · ") || "Mapping updated");
    if (lastError && (saved > 0 || unlinked > 0)) {
      toast(`Some changes failed: ${lastError}`, "error");
    }
  }

  return (
    <div className="relative isolate space-y-3">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-2 -z-10 h-28 bg-[radial-gradient(ellipse_at_top,_rgba(142,182,155,0.22),_transparent_70%)]"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-dark-primary">
              Vendor mapping
            </h1>
            {!loading || taxonomy.length > 0 ? (
              <p className="text-xs text-mid-green" title={COVERAGE_TOTALS_TITLE}>
                {taxonomyStats.categories} categories ·{" "}
                {taxonomyStats.namedSubcategories} named subcategories ·{" "}
                {taxonomyStats.vendorLinks} vendor links
                {taxonomyStats.categoryLevelLinks > 0
                  ? ` · ${taxonomyStats.categoryLevelLinks} category-level`
                  : ""}
              </p>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-mid-green">
            Category / subcategory POCs
            {taxonomyStats.categoriesWithNoNamedSubcategory > 0
              ? ` · ${taxonomyStats.categoriesWithNoNamedSubcategory} categories have no subcategory`
              : ""}
            {taxonomyStats.namedSubcategoriesWithNoVendor > 0
              ? ` · ${taxonomyStats.namedSubcategoriesWithNoVendor} subcategories have no vendor`
              : ""}
            {" · "}
            <Link
              href="/vendors"
              className="font-medium text-dark-secondary underline decoration-light-green/60 underline-offset-2 hover:text-dark-primary"
            >
              Vendor directory
            </Link>
            {" · "}
            <Link
              href="/vendors/import"
              className="font-medium text-dark-secondary underline decoration-light-green/60 underline-offset-2 hover:text-dark-primary"
            >
              Import vendors
            </Link>
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-light-green/30 bg-white/80 p-0.5 text-sm">
          <button
            type="button"
            onClick={() => {
              setTab("category");
              syncVendorMappingUrl({ tab: "category" });
            }}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              tab === "category"
                ? "bg-mid-green text-background shadow-sm"
                : "text-dark-primary/80 hover:bg-light-green/15 hover:text-dark-primary"
            }`}
          >
            By category
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("vendor");
              syncVendorMappingUrl({
                tab: "vendor",
                vendorId: selectedVendorId,
              });
            }}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              tab === "vendor"
                ? "bg-mid-green text-background shadow-sm"
                : "text-dark-primary/80 hover:bg-light-green/15 hover:text-dark-primary"
            }`}
          >
            By vendor
          </button>
        </div>
      </div>

      {loading && tab === "category" ? (
        <AppPageSkeleton variant="table" />
      ) : tab === "category" ? (
        <div className="grid animate-[login-fade-up_0.35s_ease-out] gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <MappingPanel className="sticky top-4 self-start p-3">
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mid-green" />
              <input
                value={categoryQuery}
                onChange={(event) => setCategoryQuery(event.target.value)}
                placeholder="Filter categories"
                aria-label="Filter categories"
                className="w-full rounded-xl border border-light-green/35 bg-background/60 py-2 pl-8 pr-2 text-sm outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
              />
            </div>
            <div className="mb-2 flex flex-wrap gap-1">
              {(
                [
                  ["all", "All"],
                  ["unmapped", "No vendors"],
                  ["no-subcategory", "No subcategory"],
                  ["gap", "Unmapped subs"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setCategoryListFilter(value)}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                    categoryListFilter === value
                      ? "bg-mid-green text-background"
                      : "bg-light-green/20 text-mid-green"
                  }`}
                  title={
                    value === "no-subcategory"
                      ? "Categories such as CABLE and TFT can be mapped at category level"
                      : value === "gap"
                        ? "Named subcategories that have no vendor yet"
                        : value === "unmapped"
                          ? "Categories with no vendor links"
                          : "Every taxonomy category"
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="max-h-[70vh] space-y-0.5 overflow-y-auto pr-0.5">
              {filteredCategories.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-mid-green">
                  No categories match
                </p>
              ) : (
                filteredCategories.map((row) => {
                  const active = effectiveCategory === row.category;
                  return (
                    <button
                      key={row.category}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(row.category);
                        setSelectedSubcategory(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm transition ${
                        active
                          ? "bg-mid-green text-background shadow-sm"
                          : "text-dark-primary/90 hover:bg-light-green/20"
                      }`}
                    >
                      <span className="truncate pr-2 font-medium">
                        {formatCategoryDisplayLabel(row.category)}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                          active
                            ? "bg-background/20 text-background"
                            : "bg-light-green/25 text-mid-green"
                        }`}
                      >
                        {row.vendorCount}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </MappingPanel>

          <MappingPanel className="space-y-5 p-5">
            {!showCategoryDetail ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                <MappingEmptyState>
                  {categoryPanelEmptyState === "no-matches"
                    ? "No categories match the current filter"
                    : "Select a category from the list"}
                </MappingEmptyState>
                {categoryPanelEmptyState === "no-matches" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryQuery("");
                      setCategoryListFilter("all");
                    }}
                    className="rounded-xl border border-light-green/35 bg-background/60 px-3.5 py-2 text-sm font-medium text-dark-primary transition hover:bg-light-green/15"
                  >
                    Clear filter
                  </button>
                ) : null}
              </div>
            ) : (
            <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-green/20 pb-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-dark-primary">
                  {formatCategoryDisplayLabel(activeCategory)}
                </h2>
                <p
                  className="mt-0.5 text-xs text-mid-green"
                  title="Named subcategories exclude category-level maps. Vendor count is distinct vendors in this category."
                >
                  {countNamedSubcategoryRows(subcategoryRows)} subcategories
                  {subcategoryRows.some((row) => !row.subcategory.trim())
                    ? " · category-level"
                    : ""}
                  {" · "}
                  {categoryRow?.vendorCount || 0} vendors
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={newSubcategory}
                  onChange={(event) => setNewSubcategory(event.target.value)}
                  placeholder="New subcategory"
                  aria-label="New subcategory name"
                  className="rounded-xl border border-light-green/35 bg-background/60 px-3 py-2 text-sm outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void addCustomSubcategory();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => void addCustomSubcategory()}
                  disabled={addingSubcategory || !newSubcategory.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-mid-green px-3.5 py-2 text-sm font-medium text-background transition hover:bg-dark-secondary disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
                  {addingSubcategory ? "Saving…" : "Add subcategory"}
                </button>
              </div>
            </div>

            <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
              {subcategoryRows.length === 0 ? (
                <div className="md:col-span-2 xl:col-span-3 space-y-3">
                  <MappingEmptyState>
                    No subcategories yet. Map vendors to{" "}
                    {formatCategoryDisplayLabel(activeCategory)}{" "}
                    itself, or add a subcategory above. Category-level maps
                    still match RFQs in this category.
                  </MappingEmptyState>
                  <button
                    type="button"
                    onClick={() => openMapModal("")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-mid-green px-3.5 py-2 text-sm font-medium text-background transition hover:bg-dark-secondary"
                  >
                    <UserPlus className="h-3.5 w-3.5" strokeWidth={1.6} />
                    Map vendors to this category
                  </button>
                </div>
              ) : (
                subcategoryRows.map((row) => {
                  const active = selectedSubcategory === row.subcategory;
                  const source = taxonomySourceLabel(
                    row.fromCatalog
                      ? "catalog"
                      : row.fromAdmin
                        ? "admin"
                        : "mapped"
                  );
                  return (
                    <button
                      key={row.subcategory || "__empty__"}
                      type="button"
                      onClick={() => setSelectedSubcategory(row.subcategory)}
                      className={`rounded-xl border px-3.5 py-3.5 text-left transition ${
                        active
                          ? "border-mid-green bg-mid-green text-background shadow-sm"
                          : "border-light-green/30 bg-background/40 hover:border-mid-green/45 hover:bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium">
                          {row.subcategory || "(category-level)"}
                        </p>
                        <span
                          title={source.title}
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                            active
                              ? "bg-background/20 text-background"
                              : "bg-light-green/30 text-mid-green"
                          }`}
                        >
                          {source.label}
                        </span>
                      </div>
                      <p
                        className={`mt-1.5 text-xs ${
                          active ? "text-background/80" : "text-mid-green"
                        }`}
                      >
                        {row.vendorCount} vendor
                        {row.vendorCount === 1 ? "" : "s"}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            {selectedSubRow ? (
              <div className="rounded-2xl border border-light-green/25 bg-background/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-dark-primary">
                      {selectedSubRow.subcategory || "(category-level)"}
                    </h3>
                    <p className="text-xs text-mid-green">
                      {selectedSubRow.subcategory
                        ? "Vendors mapped to this subcategory"
                        : "Vendors mapped to this category. Product price history is on each vendor."}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openMapModal(selectedSubRow.subcategory)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-mid-green px-3.5 py-2 text-sm font-medium text-background transition hover:bg-dark-secondary"
                    >
                      <UserPlus className="h-3.5 w-3.5" strokeWidth={1.6} />
                      Add vendors
                    </button>
                    {canRemoveSubcategoryBucket(selectedSubRow.subcategory) ? (
                      <button
                        type="button"
                        onClick={() =>
                          void removeSubcategory(selectedSubRow.subcategory)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200/80 bg-white px-3.5 py-2 text-sm font-medium text-red-800 transition hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                        Remove subcategory
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 overflow-hidden rounded-xl border border-light-green/25 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-dark-secondary/[0.04] text-xs text-mid-green">
                      <tr>
                        <th className="px-3.5 py-2.5 font-medium">Vendor</th>
                        <th className="px-3.5 py-2.5 font-medium">
                          Department POCs
                        </th>
                        <th className="px-3.5 py-2.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {subcategoryVendorsLoading ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-3.5 py-8 text-center text-mid-green"
                          >
                            Loading vendors…
                          </td>
                        </tr>
                      ) : subcategoryVendors.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-3.5 py-8 text-center text-mid-green"
                          >
                            No vendors mapped yet
                          </td>
                        </tr>
                      ) : (
                        subcategoryVendors.map((vendor, index) => {
                          return (
                            <tr
                              key={vendor.vendorCategoryId}
                              className={`border-t border-light-green/15 transition hover:bg-light-green/10 ${
                                index % 2 === 1 ? "bg-background/35" : ""
                              }`}
                            >
                              <td className="px-3.5 py-3">
                                <Link
                                  href={`/admin/vendors?tab=vendor&vendorId=${vendor.vendorId}`}
                                  className="font-medium text-dark-primary underline decoration-light-green/50 underline-offset-2 hover:text-mid-green"
                                  title="Open this vendor, including product price history"
                                >
                                  {vendor.vendorName}
                                </Link>
                                <div className="text-xs text-mid-green">
                                  {vendor.phone || vendor.email || "—"}
                                </div>
                              </td>
                              <td className="px-3.5 py-3">
                                {vendor.contacts.length > 0 ? (
                                  <ul className="space-y-1.5">
                                    {vendor.contacts.map((poc) => (
                                      <li key={poc.id}>
                                        <div className="text-dark-primary">
                                          {poc.name || "—"}
                                          {poc.role ? (
                                            <span className="text-xs text-mid-green">
                                              {" "}
                                              · {poc.role}
                                            </span>
                                          ) : null}
                                        </div>
                                        <div className="text-xs text-mid-green">
                                          {[poc.email, poc.phone]
                                            .filter(Boolean)
                                            .join(" · ") || "—"}
                                        </div>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <span className="text-mid-green">—</span>
                                )}
                              </td>
                              <td className="px-3.5 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void unlinkVendor(
                                      vendor.vendorId,
                                      activeCategory,
                                      selectedSubRow.subcategory
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-mid-green transition hover:bg-light-green/25"
                                  title="Unlink vendor"
                                >
                                  <Link2Off
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.6}
                                  />
                                  Unlink
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <MappingEmptyState>
                Select a subcategory to view mapped vendors and POCs.
              </MappingEmptyState>
            )}
            </>
            )}
          </MappingPanel>
        </div>
      ) : (
        <div className="grid animate-[login-fade-up_0.35s_ease-out] gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <MappingPanel className="sticky top-4 self-start p-3">
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mid-green" />
              <input
                value={vendorQuery}
                onChange={(event) => {
                  setVendorQuery(event.target.value);
                  setVendorPage(1);
                }}
                placeholder="Search vendors"
                aria-label="Search vendors"
                className="w-full rounded-xl border border-light-green/35 bg-background/60 py-2 pl-8 pr-2 text-sm outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
              />
            </div>
            <div className="mb-2 flex flex-wrap gap-1">
              {(
                [
                  ["all", "All"],
                  ["mapped", "Mapped"],
                  ["unmapped", "Unmapped"],
                  ["no-poc", "No POC"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    if (vendorMapFilter === value) return;
                    setVendorMapFilter(value);
                    setVendorPage(1);
                    setVendors([]);
                    setVendorTotal(0);
                    setVendorSearching(true);
                  }}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                    vendorMapFilter === value
                      ? "bg-mid-green text-background"
                      : "bg-light-green/20 text-mid-green"
                  }`}
                  title={
                    value === "no-poc"
                      ? "Vendors with no point of contact on file"
                      : value === "mapped"
                        ? "Vendors with at least one category mapping"
                        : value === "unmapped"
                          ? "Vendors with no category mappings"
                          : "Every vendor in this page of the directory"
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              className={`relative max-h-[70vh] space-y-0.5 overflow-y-auto pr-0.5 ${
                vendorSearching && filteredVendors.length > 0
                  ? "opacity-50 pointer-events-none"
                  : ""
              }`}
            >
              {vendorSearching ? (
                <p className="sticky top-0 z-10 bg-[#f5f9f7]/95 px-2 py-1 text-[11px] font-medium text-mid-green backdrop-blur-sm">
                  {filteredVendors.length === 0 ? "Searching…" : "Searching…"}
                </p>
              ) : null}
              {vendorSearching && filteredVendors.length === 0 ? (
                <MappingEmptyState>Searching…</MappingEmptyState>
              ) : filteredVendors.length === 0 ? (
                <MappingEmptyState>
                  {vendorQuery.trim()
                    ? "No vendors match"
                    : "No vendors found"}
                </MappingEmptyState>
              ) : (
                <>
                  <p className="px-2 pb-1 text-[11px] text-mid-green">
                    {vendorSearching
                      ? "Loading…"
                      : vendorTotal === 0
                        ? "No vendors"
                        : `${(vendorPage - 1) * 25 + 1}–${Math.min(
                            vendorPage * 25,
                            vendorTotal
                          )} of ${vendorTotal}`}
                  </p>
                  {filteredVendors.map((vendor) => {
                    const active = selectedVendorId === vendor.id;
                    const categoryCount = countVendorMappingCategories(
                      vendor.categories
                    );
                    return (
                      <button
                        key={vendor.id}
                        type="button"
                        onClick={() => {
                          const ready = vendorDetailReadyIdsRef.current.has(
                            vendor.id
                          )
                            ? vendors.find((row) => row.id === vendor.id) ||
                              null
                            : null;
                          setSelectedVendor(ready);
                          setSelectedVendorLoading(!ready);
                          setSelectedVendorId(vendor.id);
                          syncVendorMappingUrl({
                            tab: "vendor",
                            vendorId: vendor.id,
                          });
                        }}
                        className={`flex w-full flex-col rounded-xl px-2.5 py-2 text-left text-sm transition ${
                          active
                            ? "bg-mid-green text-background shadow-sm"
                            : "text-dark-primary/90 hover:bg-light-green/20"
                        }`}
                      >
                        <span className="truncate font-medium">
                          {vendor.name}
                        </span>
                        <span
                          className={`text-[11px] font-normal ${
                            active ? "text-background/80" : "text-mid-green"
                          }`}
                        >
                          <span title="Distinct categories. Category-only maps count as a category, not as a subcategory.">
                            {categoryCount} categor
                            {categoryCount === 1 ? "y" : "ies"}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  {vendorTotal > 25 ? (
                    <div className="flex items-center justify-between px-1 pb-24 pt-2">
                      <button
                        type="button"
                        disabled={vendorPage <= 1 || vendorSearching}
                        onClick={() => setVendorPage((page) => Math.max(1, page - 1))}
                        className="rounded-md px-2 py-1 text-[11px] font-medium text-mid-green disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={vendorPage * 25 >= vendorTotal || vendorSearching}
                        onClick={() => setVendorPage((page) => page + 1)}
                        className="rounded-md px-2 py-1 text-[11px] font-medium text-mid-green disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </MappingPanel>

          <MappingPanel className="p-5">
            {vendorQuery.trim() &&
            selectedVendorId &&
            !filteredVendors.some((vendor) => vendor.id === selectedVendorId) ? (
              <p className="mb-3 rounded-xl border border-light-green/40 bg-background/70 px-3 py-2 text-xs text-mid-green">
                {filteredVendors.length === 0
                  ? `No vendors match “${vendorQuery.trim()}”. `
                  : "This vendor is outside the current search. "}
                The detail below is not a search result.
                <button
                  type="button"
                  onClick={() => {
                    setVendorQuery("");
                    setVendorPage(1);
                  }}
                  className="ml-2 font-medium text-dark-secondary underline underline-offset-2"
                >
                  Clear search
                </button>
              </p>
            ) : null}
            {!selectedVendorId ? (
              <MappingEmptyState>
                Select a vendor to assign categories, subcategories, and POCs.
              </MappingEmptyState>
            ) : selectedVendorLoading &&
              (!selectedVendor || selectedVendor.id !== selectedVendorId) ? (
              <div className="space-y-4" aria-busy="true">
                <div className="border-b border-light-green/20 pb-4">
                  <h2 className="text-xl font-semibold tracking-tight text-dark-primary">
                    {vendors.find((vendor) => vendor.id === selectedVendorId)
                      ?.name || "Loading vendor…"}
                  </h2>
                  <p className="mt-1.5 text-xs text-mid-green">
                    Loading mappings and POCs…
                  </p>
                </div>
                <div className="space-y-2 rounded-xl border border-light-green/25 bg-white/70 p-4">
                  <div className="h-3 w-1/3 animate-pulse rounded bg-light-green/35" />
                  <div className="h-10 animate-pulse rounded-lg bg-light-green/25" />
                  <div className="h-10 animate-pulse rounded-lg bg-light-green/20" />
                  <div className="h-10 animate-pulse rounded-lg bg-light-green/25" />
                </div>
              </div>
            ) : !selectedVendor || selectedVendor.id !== selectedVendorId ? (
              <MappingEmptyState>
                Could not load this vendor. Try selecting it again.
              </MappingEmptyState>
            ) : (
              <div
                className={`space-y-4 transition-opacity ${
                  selectedVendorLoading ? "opacity-60" : ""
                }`}
                aria-busy={selectedVendorLoading}
              >
                {(() => {
                  const companyPocs = filterRealCompanyLevelContacts(
                    selectedVendor.contacts,
                    selectedVendor.name
                  );
                  const mappedPocCount = countUniqueMappedPocs(
                    selectedVendor.contacts,
                    selectedVendor.name
                  );
                  const categoryGroups = Object.entries(
                    selectedVendor.categories.reduce<
                      Record<
                        string,
                        Array<(typeof selectedVendor.categories)[number]>
                      >
                    >((acc, mapping) => {
                      const key = mapping.category || "Uncategorized";
                      if (!acc[key]) acc[key] = [];
                      acc[key].push(mapping);
                      return acc;
                    }, {})
                  )
                    .map(([category, mappings]) => [
                      category,
                      mappings
                        .slice()
                        .sort((a, b) =>
                          (a.subcategory || "").localeCompare(
                            b.subcategory || ""
                          )
                        ),
                    ] as const)
                    .sort(([a], [b]) => a.localeCompare(b));
                  const categoryCount = countVendorMappingCategories(
                    selectedVendor.categories
                  );
                  const subcategoryCount = countVendorMappingSubcategories(
                    selectedVendor.categories
                  );

                  return (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-green/20 pb-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-xl font-semibold tracking-tight text-dark-primary">
                              {selectedVendor.name}
                            </h2>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                selectedVendor.active
                                  ? "bg-mid-green/15 text-mid-green"
                                  : "bg-dark-primary/10 text-mid-green"
                              }`}
                            >
                              {selectedVendor.active ? "Active" : "Inactive"}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-mid-green">
                            {[selectedVendor.phone, selectedVendor.email]
                              .filter(Boolean)
                              .join(" · ") || "No company contact"}
                            {" · "}
                            {categoryCount} categor
                            {categoryCount === 1 ? "y" : "ies"}
                            {" · "}
                            {subcategoryCount} subcategor
                            {subcategoryCount === 1 ? "y" : "ies"}
                            {" · "}
                            {mappedPocCount} mapped POC
                            {mappedPocCount === 1 ? "" : "s"}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCompanyPocsOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-light-green/35 bg-white px-3.5 py-2 text-sm font-medium text-dark-primary transition hover:bg-light-green/15"
                          >
                            <Users
                              className="h-3.5 w-3.5 text-mid-green"
                              strokeWidth={1.6}
                            />
                            Company POCs
                            <span className="rounded-md bg-mid-green/15 px-1.5 py-0.5 text-[11px] text-mid-green">
                              {companyPocs.length}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAssignForm(
                                assignFormFromVendor(
                                  selectedVendor,
                                  PRODUCT_CATEGORIES[0]
                                )
                              );
                              setAssignCustomSubcategory("");
                              setAssignCustomKeywords("");
                              setAvailablePocs([]);
                              setAssignOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-mid-green px-3.5 py-2 text-sm font-medium text-background transition hover:bg-dark-secondary"
                          >
                            <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
                            Assign category
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-light-green/25 bg-white">
                        <table className="w-full min-w-[760px] text-left text-sm">
                          <thead className="bg-dark-secondary/[0.04] text-xs text-mid-green">
                            <tr>
                              <th className="px-3.5 py-2.5 font-medium">
                                Subcategory
                              </th>
                              <th className="px-3.5 py-2.5 font-medium">
                                Keywords
                              </th>
                              <th className="px-3.5 py-2.5 font-medium">
                                POC name
                              </th>
                              <th className="px-3.5 py-2.5 font-medium">
                                Role
                              </th>
                              <th className="px-3.5 py-2.5 font-medium">
                                Email
                              </th>
                              <th className="px-3.5 py-2.5 font-medium">
                                Phone
                              </th>
                              <th className="px-3.5 py-2.5 font-medium" />
                            </tr>
                          </thead>
                          <tbody>
                            {categoryGroups.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={7}
                                  className="px-3.5 py-10 text-center text-mid-green"
                                >
                                  No category mappings yet
                                </td>
                              </tr>
                            ) : (
                              categoryGroups.flatMap(
                                ([category, mappings]) => {
                                  const groupLabel = vendorMappingGroupLabel(mappings);
                                  const headerRow = (
                                    <tr
                                      key={`cat-${category}`}
                                      className="border-t border-light-green/20 bg-mid-green/[0.08]"
                                    >
                                      <td
                                        colSpan={7}
                                        className="px-3.5 py-2.5 font-semibold text-dark-primary"
                                      >
                                        {formatCategoryDisplayLabel(category)}
                                        <span className="ml-2 text-xs font-normal text-mid-green">
                                          {groupLabel}
                                        </span>
                                      </td>
                                    </tr>
                                  );

                                  const mappingRows = mappings.flatMap(
                                    (mapping) => {
                                      const pocs =
                                        selectedVendor.contacts.filter(
                                          (contact) =>
                                            contact.vendorCategoryId ===
                                              mapping.id ||
                                            (contact.category ===
                                              mapping.category &&
                                              (contact.subcategory || "") ===
                                                (mapping.subcategory || ""))
                                        );
                                      const rows =
                                        pocs.length > 0
                                          ? pocs
                                          : [
                                              {
                                                id: undefined,
                                                name: "",
                                                email: "",
                                                phone: "",
                                                role: "",
                                                isPrimary: false,
                                              },
                                            ];
                                      return rows.map((poc, pocIndex) => (
                                        <tr
                                          key={`${mapping.id || mapping.category}-${mapping.subcategory}-${poc.id || pocIndex}`}
                                          className="border-t border-light-green/15 align-top transition hover:bg-light-green/10"
                                        >
                                          <td className="px-3.5 py-2.5 font-medium text-dark-primary">
                                            {pocIndex === 0
                                              ? mapping.subcategory || "—"
                                              : ""}
                                          </td>
                                          <td className="px-3.5 py-2.5 text-xs text-mid-green">
                                            {pocIndex === 0
                                              ? mapping.keywords?.length
                                                ? mapping.keywords.join(", ")
                                                : "—"
                                              : ""}
                                          </td>
                                          <td className="px-3.5 py-2.5">
                                            {poc.name ? (
                                              <span className="inline-flex items-center gap-1.5">
                                                {poc.name}
                                                {poc.isPrimary ? (
                                                  <span
                                                    title={PRIMARY_POC_TITLE}
                                                    className="rounded-md bg-mid-green/15 px-1.5 py-0.5 text-[10px] font-medium text-mid-green"
                                                  >
                                                    Primary
                                                  </span>
                                                ) : null}
                                              </span>
                                            ) : (
                                              <span className="text-mid-green">
                                                {mapping.subcategory
                                                  ? "No subcategory POC"
                                                  : "No category POC"}
                                              </span>
                                            )}
                                          </td>
                                          <td className="px-3.5 py-2.5 text-mid-green">
                                            {poc.role || "—"}
                                          </td>
                                          <td className="px-3.5 py-2.5 text-mid-green">
                                            {poc.email || "—"}
                                          </td>
                                          <td className="px-3.5 py-2.5 text-mid-green">
                                            {poc.phone || "—"}
                                          </td>
                                          <td className="px-3.5 py-2.5 text-right">
                                            {pocIndex === 0 ? (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  void unlinkVendor(
                                                    selectedVendor.id,
                                                    mapping.category,
                                                    mapping.subcategory
                                                  )
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-mid-green transition hover:bg-light-green/25"
                                              >
                                                <Link2Off
                                                  className="h-3.5 w-3.5"
                                                  strokeWidth={1.6}
                                                />
                                                Remove
                                              </button>
                                            ) : null}
                                          </td>
                                        </tr>
                                      ));
                                    }
                                  );

                                  return [headerRow, ...mappingRows];
                                }
                              )
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}
                <section className="rounded-xl border border-light-green/25 bg-white/70 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-dark-primary">
                      Product price history
                    </h3>
                    <Link
                      href="/vendors/import"
                      className="text-xs font-medium text-dark-secondary underline decoration-light-green/60 underline-offset-2"
                    >
                      Bulk vendor import
                    </Link>
                  </div>
                  <p className="mt-1 text-xs text-mid-green">
                    Last price this vendor quoted for a product. This is quote
                    history, not a catalog price list.
                  </p>
                  {(selectedVendor.productHistory || []).length === 0 ? (
                    <p className="mt-3 text-sm text-mid-green">
                      No product prices stored for this vendor yet.
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="text-xs text-mid-green">
                          <tr>
                            <th className="py-1.5 pr-3 font-medium">Product</th>
                            <th className="py-1.5 pr-3 font-medium">Last price</th>
                            <th className="py-1.5 pr-3 font-medium">Quoted</th>
                            <th className="py-1.5 font-medium">RFQ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(selectedVendor.productHistory || []).map((row) => (
                            <tr
                              key={row.id || `${row.productKey}-${row.lastQuotedAt}`}
                              className="border-t border-light-green/20"
                            >
                              <td className="py-1.5 pr-3">{row.productKey}</td>
                              <td className="py-1.5 pr-3 tabular-nums">
                                {Number(row.lastPrice).toLocaleString("en-IN", {
                                  style: "currency",
                                  currency: "INR",
                                  maximumFractionDigits: 2,
                                })}
                              </td>
                              <td className="py-1.5 pr-3 text-xs text-mid-green">
                                {row.lastQuotedAt
                                  ? new Date(row.lastQuotedAt).toLocaleDateString(
                                      "en-IN"
                                    )
                                  : "—"}
                              </td>
                              <td className="py-1.5 text-xs">
                                {row.sourceRfqId ? (
                                  <Link
                                    href={`/rfq/${row.sourceRfqId}`}
                                    className="text-dark-secondary underline underline-offset-2"
                                  >
                                    Open RFQ
                                  </Link>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}
          </MappingPanel>
        </div>
      )}

      {companyPocsOpen && selectedVendor ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/45 p-4 backdrop-blur-[2px]"
          {...dialogBackdropDismissProps(() => setCompanyPocsOpen(false))}
        >
          <div
            className="flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-light-green/25 bg-background shadow-[0_24px_64px_rgba(11,43,38,0.22)] animate-[login-fade-up_0.3s_ease-out]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="company-pocs-title"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                setCompanyPocsOpen(false);
              }
            }}
          >
            <div className="flex items-center justify-between gap-4 border-b border-light-green/20 bg-white/70 px-5 py-3.5">
              <div className="min-w-0">
                <h2
                  id="company-pocs-title"
                  className="truncate text-base font-semibold text-dark-primary"
                >
                  Company-level POCs
                  <span className="ml-2 font-normal text-mid-green">
                    · {selectedVendor.name}
                  </span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCompanyPocsOpen(false)}
                className="rounded-xl p-1.5 text-mid-green transition hover:bg-light-green/20"
                aria-label="Close"
              >
                <X className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </div>
            <div className="p-5">
              <div className="overflow-x-auto rounded-xl border border-light-green/25 bg-white">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-dark-secondary/[0.04] text-xs text-mid-green">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium">Name</th>
                      <th className="px-3.5 py-2.5 font-medium">Role</th>
                      <th className="px-3.5 py-2.5 font-medium">Email</th>
                      <th className="px-3.5 py-2.5 font-medium">Phone</th>
                      <th className="px-3.5 py-2.5 font-medium">Primary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filterRealCompanyLevelContacts(
                      selectedVendor.contacts,
                      selectedVendor.name
                    ).length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-3 py-6 text-center text-mid-green"
                        >
                          No company-level contacts
                        </td>
                      </tr>
                    ) : (
                      filterRealCompanyLevelContacts(
                        selectedVendor.contacts,
                        selectedVendor.name
                      ).map((contact) => (
                          <tr
                            key={
                              contact.id ||
                              `${contact.email}-${contact.phone}`
                            }
                            className="border-t border-light-green/20"
                          >
                            <td className="px-3 py-2.5 font-medium text-dark-primary">
                              {contact.name || "—"}
                            </td>
                            <td className="px-3 py-2.5 text-mid-green">
                              {contact.role || "—"}
                            </td>
                            <td className="px-3 py-2.5 text-mid-green">
                              {contact.email || "—"}
                            </td>
                            <td className="px-3 py-2.5 text-mid-green">
                              {contact.phone || "—"}
                            </td>
                            <td className="px-3 py-2.5 text-mid-green">
                              {contact.isPrimary ? "Yes" : "—"}
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {mapOpen && selectedSubcategory != null ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/45 p-3 backdrop-blur-[2px]"
          {...dialogBackdropDismissProps(() => setMapOpen(false))}
        >
          <form
            noValidate
            onSubmit={submitMap}
            className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-light-green/25 bg-background shadow-[0_24px_64px_rgba(11,43,38,0.22)] animate-[login-fade-up_0.3s_ease-out]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="map-vendor-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="shrink-0 border-b border-light-green/20 bg-white/70 px-5 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id="map-vendor-title"
                    className="truncate text-base font-semibold text-dark-primary"
                  >
                    Add vendors
                    <span className="ml-2 text-sm font-normal text-mid-green">
                      {formatCategoryDisplayLabel(activeCategory)}
                      {selectedSubcategory
                        ? ` / ${selectedSubcategory}`
                        : " · category-level"}
                    </span>
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMapOpen(false)}
                  className="rounded-xl p-1.5 text-mid-green transition hover:bg-light-green/20"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" strokeWidth={1.6} />
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-0.5 rounded-xl bg-dark-primary/[0.04] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setMapNewVendorValidation(null);
                    setMapForm((current) => ({
                      ...emptyMapForm(),
                      mode: "existing",
                      keywords: current.keywords,
                    }));
                    setMapSelectedVendors([]);
                    setMapVendorSearch("");
                    setMapSearchOpen(true);
                  }}
                  className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                    mapForm.mode === "existing"
                      ? "bg-white text-dark-primary shadow-sm"
                      : "text-mid-green"
                  }`}
                >
                  Existing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMapNewVendorValidation(null);
                    setMapForm((current) => ({
                      ...emptyMapForm(),
                      mode: "new",
                      keywords: current.keywords,
                    }));
                    setMapSelectedVendors([]);
                    setMapVendorSearch("");
                    setMapSearchOpen(false);
                  }}
                  className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                    mapForm.mode === "new"
                      ? "bg-white text-dark-primary shadow-sm"
                      : "text-mid-green"
                  }`}
                >
                  New vendor
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {mapForm.mode === "existing" ? (
                <section className="space-y-2">
                  {mapSelectedVendors.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-mid-green">
                        Selected · {mapSelectedVendors.length}
                      </p>
                      <div className="space-y-2">
                        {mapSelectedVendors.map((vendor) => {
                          const pocs =
                            mapForm.vendorContacts[vendor.id] || [emptyPoc()];
                          return (
                            <div
                              key={vendor.id}
                              className="rounded-lg border border-mid-green/25 bg-mid-green/5 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">
                                    {vendor.name}
                                  </p>
                                  <p className="truncate text-[11px] text-mid-green">
                                    {[vendor.phone, vendor.email]
                                      .filter(Boolean)
                                      .join(" · ") || "No company contact"}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    removeMapSelectedVendor(vendor.id)
                                  }
                                  className="shrink-0 rounded p-1 text-mid-green hover:bg-light-green/30"
                                  aria-label={`Remove ${vendor.name}`}
                                >
                                  <X
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.6}
                                  />
                                </button>
                              </div>

                              <div className="mt-2 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="inline-flex items-center gap-1 text-[11px] font-medium text-dark-primary">
                                    <Users
                                      className="h-3 w-3 text-mid-green"
                                      strokeWidth={1.6}
                                    />
                                    POCs for this vendor
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => addMapVendorPoc(vendor.id)}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-mid-green hover:text-dark-primary"
                                  >
                                    <Plus
                                      className="h-3 w-3"
                                      strokeWidth={1.6}
                                    />
                                    Add POC
                                  </button>
                                </div>
                                {pocs.map((contact, index) => (
                                  <div
                                    key={`${vendor.id}-poc-${index}`}
                                    className="rounded-md border border-dark-primary/8 bg-white p-2"
                                  >
                                    <div className="mb-1 flex items-center justify-between">
                                      <span className="text-[10px] font-medium uppercase tracking-wide text-mid-green">
                                        POC {index + 1}
                                      </span>
                                      {pocs.length > 1 ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            removeMapVendorPoc(
                                              vendor.id,
                                              index
                                            )
                                          }
                                          className="text-[11px] text-mid-green hover:text-red-700"
                                        >
                                          Remove
                                        </button>
                                      ) : null}
                                    </div>
                                    <div className="grid grid-cols-2 gap-1.5">
                                      <input
                                        value={contact.name}
                                        onChange={(event) =>
                                          updateMapVendorPoc(
                                            vendor.id,
                                            index,
                                            { name: event.target.value }
                                          )
                                        }
                                        placeholder="Name"
                                        className="rounded-md border border-dark-primary/10 bg-background px-2 py-1.5 text-sm outline-none focus:border-mid-green"
                                      />
                                      <input
                                        value={contact.role}
                                        onChange={(event) =>
                                          updateMapVendorPoc(
                                            vendor.id,
                                            index,
                                            { role: event.target.value }
                                          )
                                        }
                                        placeholder="Role"
                                        className="rounded-md border border-dark-primary/10 bg-background px-2 py-1.5 text-sm outline-none focus:border-mid-green"
                                      />
                                      <input
                                        type="email"
                                        value={contact.email}
                                        onChange={(event) =>
                                          updateMapVendorPoc(
                                            vendor.id,
                                            index,
                                            { email: event.target.value }
                                          )
                                        }
                                        placeholder="Email"
                                        className="rounded-md border border-dark-primary/10 bg-background px-2 py-1.5 text-sm outline-none focus:border-mid-green"
                                      />
                                      <input
                                        value={contact.phone}
                                        onChange={(event) =>
                                          updateMapVendorPoc(
                                            vendor.id,
                                            index,
                                            { phone: event.target.value }
                                          )
                                        }
                                        placeholder="Phone"
                                        className="rounded-md border border-dark-primary/10 bg-background px-2 py-1.5 text-sm outline-none focus:border-mid-green"
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-mid-green">
                      Search & add more
                    </p>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mid-green" />
                      <input
                        autoFocus
                        value={mapVendorSearch}
                        onChange={(event) => {
                          setMapVendorSearch(event.target.value);
                          setMapSearchOpen(true);
                        }}
                        onFocus={() => setMapSearchOpen(true)}
                        placeholder="Type name, phone, or email…"
                        className="w-full rounded-lg border border-dark-primary/10 bg-white py-2 pl-8 pr-8 text-sm outline-none focus:border-mid-green"
                      />
                      {mapVendorSearch ? (
                        <button
                          type="button"
                          onClick={() => setMapVendorSearch("")}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-mid-green hover:bg-dark-primary/5"
                          aria-label="Clear search"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    {mapSearchOpen ? (
                      <div className="max-h-40 overflow-y-auto rounded-lg border border-dark-primary/8 bg-white">
                        {mapSearching ? (
                          <p className="px-3 py-4 text-center text-xs text-mid-green">
                            Searching…
                          </p>
                        ) : mapVendorMatches.length === 0 ? (
                          <p className="px-3 py-4 text-center text-xs text-mid-green">
                            {mapVendorSearch.trim()
                              ? "No matches"
                              : "Start typing to search"}
                          </p>
                        ) : (
                          mapVendorMatches.map((vendor) => {
                            const selected = mapForm.vendorIds.includes(
                              vendor.id
                            );
                            const alreadyMapped = subcategoryVendors.some(
                              (row) => row.vendorId === vendor.id
                            );
                            return (
                              <button
                                key={vendor.id}
                                type="button"
                                disabled={alreadyMapped}
                                onClick={() =>
                                  void selectExistingVendor(vendor.id)
                                }
                                className={`flex w-full items-start justify-between gap-2 border-b border-dark-primary/5 px-3 py-2 text-left last:border-b-0 disabled:opacity-50 ${
                                  selected
                                    ? "bg-mid-green/10"
                                    : "hover:bg-mid-green/8"
                                }`}
                              >
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-medium">
                                    {vendor.name}
                                  </span>
                                  <span className="block truncate text-[11px] text-mid-green">
                                    {[vendor.phone, vendor.email]
                                      .filter(Boolean)
                                      .join(" · ") || "No contact"}
                                  </span>
                                </span>
                                <span className="shrink-0 pt-0.5 text-[10px] font-medium text-mid-green">
                                  {alreadyMapped
                                    ? "Mapped"
                                    : selected
                                      ? "Selected"
                                      : "Add"}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    ) : null}
                  </div>

                  {mapVendorLoading ? (
                    <p className="py-2 text-center text-xs text-mid-green">
                      Loading…
                    </p>
                  ) : null}
                </section>
              ) : (
                <section className="grid gap-2 sm:grid-cols-3">
                  {mapNewVendorValidation && !mapNewVendorValidation.valid ? (
                    <div
                      role="alert"
                      className="sm:col-span-3 rounded-lg border border-red-200/80 bg-red-50 px-3 py-2 text-xs text-red-800"
                    >
                      {mapNewVendorValidation.messages.join(" ")}
                    </div>
                  ) : null}
                  <label className="block text-xs sm:col-span-3">
                    <span className="text-mid-green">Vendor name</span>
                    <input
                      value={mapForm.name}
                      onChange={(event) => {
                        setMapNewVendorValidation(null);
                        setMapForm((current) => ({
                          ...current,
                          name: event.target.value,
                        }));
                      }}
                      aria-invalid={
                        mapNewVendorValidation?.valid === false &&
                        mapNewVendorValidation.fields.includes("name")
                      }
                      className={`mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 text-sm outline-none focus:border-mid-green ${
                        mapNewVendorValidation?.valid === false &&
                        mapNewVendorValidation.fields.includes("name")
                          ? "border-red-300"
                          : "border-dark-primary/10"
                      }`}
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="text-mid-green">Phone</span>
                    <input
                      value={mapForm.phone}
                      onChange={(event) =>
                        setMapForm((current) => ({
                          ...current,
                          phone: event.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-dark-primary/10 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-mid-green"
                    />
                  </label>
                  <label className="block text-xs sm:col-span-2">
                    <span className="text-mid-green">Email</span>
                    <input
                      type="email"
                      value={mapForm.email}
                      onChange={(event) => {
                        setMapNewVendorValidation(null);
                        setMapForm((current) => ({
                          ...current,
                          email: event.target.value,
                        }));
                      }}
                      aria-invalid={
                        mapNewVendorValidation?.valid === false &&
                        mapNewVendorValidation.fields.includes("email")
                      }
                      className={`mt-1 w-full rounded-lg border bg-white px-2.5 py-1.5 text-sm outline-none focus:border-mid-green ${
                        mapNewVendorValidation?.valid === false &&
                        mapNewVendorValidation.fields.includes("email")
                          ? "border-red-300"
                          : "border-dark-primary/10"
                      }`}
                    />
                  </label>
                </section>
              )}

              {mapForm.mode === "new" ? (
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="inline-flex items-center gap-1 text-xs font-medium text-dark-primary">
                      <Users
                        className="h-3.5 w-3.5 text-mid-green"
                        strokeWidth={1.6}
                      />
                      Department POCs
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setMapForm((current) => ({
                          ...current,
                          contacts: [...current.contacts, emptyPoc()],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-mid-green hover:text-dark-primary"
                    >
                      <Plus className="h-3 w-3" strokeWidth={1.6} />
                      Add POC
                    </button>
                  </div>
                  {mapForm.contacts.map((contact, index) => (
                    <div
                      key={index}
                      className="rounded-lg border border-dark-primary/8 bg-white p-2.5"
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[10px] font-medium uppercase tracking-wide text-mid-green">
                          POC {index + 1}
                        </span>
                        {mapForm.contacts.length > 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setMapForm((current) => ({
                                ...current,
                                contacts: current.contacts.filter(
                                  (_, contactIndex) => contactIndex !== index
                                ),
                              }))
                            }
                            className="text-[11px] text-mid-green hover:text-red-700"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          value={contact.name}
                          onChange={(event) =>
                            updateMapPoc(index, { name: event.target.value })
                          }
                          placeholder="Name"
                          className="rounded-md border border-dark-primary/10 bg-background px-2 py-1.5 text-sm outline-none focus:border-mid-green"
                        />
                        <input
                          value={contact.role}
                          onChange={(event) =>
                            updateMapPoc(index, { role: event.target.value })
                          }
                          placeholder="Role"
                          className="rounded-md border border-dark-primary/10 bg-background px-2 py-1.5 text-sm outline-none focus:border-mid-green"
                        />
                        <input
                          type="email"
                          value={contact.email}
                          onChange={(event) =>
                            updateMapPoc(index, {
                              email: event.target.value,
                            })
                          }
                          placeholder="Email"
                          className="rounded-md border border-dark-primary/10 bg-background px-2 py-1.5 text-sm outline-none focus:border-mid-green"
                        />
                        <input
                          value={contact.phone}
                          onChange={(event) =>
                            updateMapPoc(index, {
                              phone: event.target.value,
                            })
                          }
                          placeholder="Phone"
                          className="rounded-md border border-dark-primary/10 bg-background px-2 py-1.5 text-sm outline-none focus:border-mid-green"
                        />
                      </div>
                    </div>
                  ))}
                </section>
              ) : null}

              <input
                value={mapForm.keywords}
                onChange={(event) =>
                  setMapForm((current) => ({
                    ...current,
                    keywords: event.target.value,
                  }))
                }
                placeholder="Keywords (optional, shared)"
                className="w-full rounded-lg border border-dark-primary/10 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-mid-green"
              />
            </div>

            <div className="flex shrink-0 justify-end gap-2 border-t border-light-green/20 bg-white/50 px-5 py-3">
              <button
                type="button"
                onClick={() => setMapOpen(false)}
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-mid-green transition hover:bg-light-green/20"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  mapSaving ||
                  mapVendorLoading ||
                  (mapForm.mode === "existing" &&
                    mapForm.vendorIds.length === 0) ||
                  (mapForm.mode === "new" && !newVendorMapHasRequiredFields)
                }
                title={
                  mapForm.mode === "new" && !newVendorMapHasRequiredFields
                    ? NEW_VENDOR_MAP_SAVE_DISABLED_TITLE
                    : undefined
                }
                className="rounded-xl bg-mid-green px-3.5 py-2 text-sm font-medium text-background transition hover:bg-dark-secondary disabled:opacity-60"
              >
                {mapSaving
                  ? "Saving…"
                  : mapForm.mode === "existing" &&
                      mapForm.vendorIds.length > 1
                    ? `Save ${mapForm.vendorIds.length} mappings`
                    : "Save mapping"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {assignOpen && selectedVendor ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/45 p-4 backdrop-blur-[2px]"
          {...dialogBackdropDismissProps(() => setAssignOpen(false))}
        >
          <form
            onSubmit={submitCategoryAssign}
            className="flex h-[min(88vh,52rem)] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-light-green/25 bg-background shadow-[0_24px_64px_rgba(11,43,38,0.22)] animate-[login-fade-up_0.3s_ease-out]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-category-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-light-green/20 bg-white/70 px-5 py-3.5">
              <div className="min-w-0">
                <h2
                  id="assign-category-title"
                  className="truncate text-base font-semibold text-dark-primary"
                >
                  Assign category
                  <span className="ml-2 font-normal text-mid-green">
                    · {selectedVendor.name}
                  </span>
                </h2>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAssignOpen(false)}
                  className="rounded-xl px-3.5 py-1.5 text-sm font-medium text-mid-green transition hover:bg-light-green/20"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assignSaving || assignSaveState.disabled}
                  title={assignSaveState.help}
                  className="rounded-xl bg-mid-green px-3.5 py-1.5 text-sm font-medium text-background transition hover:bg-dark-secondary disabled:opacity-50"
                >
                  {assignSaveState.label}
                </button>
                <button
                  type="button"
                  onClick={() => setAssignOpen(false)}
                  className="rounded-xl p-1.5 text-mid-green transition hover:bg-light-green/20"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" strokeWidth={1.6} />
                </button>
              </div>
            </div>

            <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-5 lg:grid-cols-3 lg:grid-rows-1 lg:overflow-hidden">
              <section className="flex min-h-0 min-w-0 flex-col gap-3 rounded-2xl border border-light-green/25 bg-white/80 p-4 shadow-[0_4px_16px_rgba(11,43,38,0.04)] lg:h-full lg:overflow-hidden">
                <label className="block shrink-0 text-xs">
                  <span className="mb-1 block font-medium text-mid-green">
                    Category
                  </span>
                  <select
                    value={assignForm.category}
                    onChange={(event) =>
                      setAssignForm(
                        assignFormFromVendor(
                          selectedVendor,
                          event.target.value
                        )
                      )
                    }
                    className="h-9 w-full rounded-xl border border-light-green/35 bg-white px-2.5 text-sm outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15"
                  >
                    {PRODUCT_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {formatCategoryDisplayLabel(category)}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex min-h-0 flex-1 flex-col">
                  <p className="mb-1.5 shrink-0 text-xs font-medium text-mid-green">
                    Subcategories
                    {assignForm.subcategories.length > 0
                      ? ` · ${assignForm.subcategories.length} selected`
                      : ""}
                  </p>
                  <label className="mb-2 flex shrink-0 items-start gap-2 rounded-lg border border-light-green/30 bg-background/60 px-2.5 py-2 text-xs text-dark-primary">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={assignForm.categoryLevel}
                      onChange={(event) =>
                        setAssignForm((current) => ({
                          ...current,
                          categoryLevel: event.target.checked,
                        }))
                      }
                    />
                    <span>
                      <span className="font-medium">Map at category level</span>
                      <span className="mt-0.5 block text-[11px] text-mid-green">
                        Use this when there is no subcategory, such as CABLE or
                        TFT. The vendor still matches RFQs in this category.
                      </span>
                    </span>
                  </label>
                  <p className="mb-2 shrink-0 text-[11px] text-mid-green">
                    {assignSaveState.help}
                  </p>
                  {subcategoryOptionsForAssign.length === 0 ? (
                    <p className="shrink-0 rounded-lg border border-dashed border-light-green/40 px-3 py-2 text-xs text-mid-green">
                      No subcategories yet — add one below, or map the category
                      itself.
                    </p>
                  ) : (
                    <div className="max-h-[min(40vh,22rem)] space-y-2 overflow-y-auto overscroll-contain pr-0.5 lg:max-h-none lg:min-h-0 lg:flex-1">
                      {subcategoryOptionsForAssign.map((subcategory) => {
                        const checked =
                          assignForm.subcategories.includes(subcategory);
                        const removing =
                          assignRemovingSubcategory === subcategory;
                        return (
                          <div
                            key={subcategory}
                            className={`rounded-lg border p-2 ${
                              checked
                                ? "border-mid-green/40 bg-mid-green/5"
                                : "border-light-green/35 bg-white"
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  toggleAssignSubcategory(subcategory)
                                }
                                className={`min-w-0 flex-1 truncate rounded-md px-2 py-1 text-left text-xs font-medium ${
                                  checked
                                    ? "bg-mid-green text-background"
                                    : "bg-light-green/15 text-dark-primary hover:bg-light-green/25"
                                }`}
                              >
                                {subcategory}
                                {checked ? " · selected" : ""}
                              </button>
                              <button
                                type="button"
                                disabled={removing}
                                onClick={() =>
                                  void removeAssignSubcategory(subcategory)
                                }
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-mid-green hover:bg-light-green/25 disabled:opacity-50"
                                aria-label={`Unlink ${subcategory}`}
                                title="Unlink this vendor from subcategory"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  strokeWidth={1.6}
                                />
                              </button>
                            </div>
                            {checked ? (
                              <input
                                value={
                                  assignForm.subcategoryKeywords[
                                    subcategory
                                  ] || ""
                                }
                                onChange={(event) =>
                                  updateAssignSubcategoryKeywords(
                                    subcategory,
                                    event.target.value
                                  )
                                }
                                placeholder="Keywords (comma separated)"
                                className="mt-1.5 h-8 w-full rounded-lg border border-light-green/40 bg-white px-2.5 text-xs outline-none focus:border-mid-green"
                              />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="mt-2 shrink-0 space-y-1.5 rounded-lg border border-dashed border-light-green/40 p-2">
                    <p className="text-[11px] font-medium text-mid-green">
                      Add & map subcategory
                    </p>
                    <p className="text-[10px] text-mid-green">
                      Saves to taxonomy and maps this vendor immediately.
                    </p>
                    <input
                      value={assignCustomSubcategory}
                      onChange={(event) =>
                        setAssignCustomSubcategory(event.target.value)
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void addCustomAssignSubcategory();
                        }
                      }}
                      placeholder="Subcategory name"
                      className="h-8 w-full rounded-lg border border-light-green/40 bg-white px-2.5 text-xs outline-none focus:border-mid-green"
                    />
                    <input
                      value={assignCustomKeywords}
                      onChange={(event) =>
                        setAssignCustomKeywords(event.target.value)
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void addCustomAssignSubcategory();
                        }
                      }}
                      placeholder="Keywords (optional)"
                      className="h-8 w-full rounded-lg border border-light-green/40 bg-white px-2.5 text-xs outline-none focus:border-mid-green"
                    />
                    <button
                      type="button"
                      disabled={
                        assignAddingSubcategory ||
                        !assignCustomSubcategory.trim()
                      }
                      onClick={() => void addCustomAssignSubcategory()}
                      className="h-8 w-full rounded-lg border border-light-green/40 bg-white text-xs font-medium hover:bg-light-green/15 disabled:opacity-50"
                    >
                      {assignAddingSubcategory
                        ? "Saving…"
                        : "Add & map subcategory"}
                    </button>
                  </div>
                </div>
              </section>

              <section className="flex min-h-0 min-w-0 flex-col gap-2 rounded-2xl border border-light-green/25 bg-white/80 p-4 shadow-[0_4px_16px_rgba(11,43,38,0.04)] lg:h-full lg:overflow-hidden">
                <p className="shrink-0 text-xs font-medium text-mid-green">
                  Available POCs
                  {availablePocs.length > 0
                    ? ` · ${availablePocs.length}`
                    : ""}
                </p>
                {assignForm.subcategories.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-light-green/35 px-3 py-6 text-center text-xs text-mid-green">
                    Select subcategories to load contacts.
                  </p>
                ) : availablePocsLoading ? (
                  <p className="rounded-lg border border-dashed border-light-green/35 px-3 py-6 text-center text-xs text-mid-green">
                    Loading…
                  </p>
                ) : availablePocs.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-light-green/35 px-3 py-6 text-center text-xs text-mid-green">
                    No existing POCs. Enter one in Mapping POCs.
                  </p>
                ) : (
                  <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-0.5">
                    {availablePocs.map((contact) => {
                      const alreadyUsed = assignForm.contacts.some(
                        (row) =>
                          pocKey({
                            name: row.name,
                            email: row.email,
                            phone: row.phone,
                          }) ===
                          pocKey({
                            name: contact.name,
                            email: contact.email,
                            phone: contact.phone,
                          })
                      );
                      const scopeLabel = !contact.vendorCategoryId
                        ? "Company contact"
                        : [contact.category, contact.subcategory]
                            .filter(Boolean)
                            .join(" / ") || "Mapped contact";
                      return (
                        <button
                          key={pocKey(contact)}
                          type="button"
                          disabled={alreadyUsed}
                          onClick={() => addAvailablePoc(contact)}
                          className={`w-full rounded-lg border p-3 text-left transition ${
                            alreadyUsed
                              ? "border-mid-green/25 bg-mid-green/10"
                              : "border-light-green/40 bg-white hover:border-mid-green hover:bg-light-green/10"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-sm font-medium text-dark-primary">
                              {contact.name || "Unnamed POC"}
                            </p>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                alreadyUsed
                                  ? "bg-mid-green/20 text-mid-green"
                                  : "bg-light-green/30 text-dark-secondary"
                              }`}
                            >
                              {alreadyUsed ? "Added" : "Use"}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-mid-green">
                            {contact.role || "Category POC"}
                            {contact.isPrimary ? (
                              <span title={PRIMARY_POC_TITLE}> · Primary</span>
                            ) : (
                              ""
                            )}
                          </p>
                          <div className="mt-2 space-y-0.5 text-[11px] text-dark-secondary">
                            <p className="truncate">
                              {contact.email || "No email"}
                            </p>
                            <p className="truncate">
                              {contact.phone || "No phone"}
                            </p>
                          </div>
                          <p className="mt-2 truncate text-[10px] text-mid-green">
                            {scopeLabel}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="flex min-h-0 min-w-0 flex-col gap-2 rounded-2xl border border-light-green/25 bg-white/80 p-4 shadow-[0_4px_16px_rgba(11,43,38,0.04)] lg:h-full lg:overflow-hidden">
                <div className="flex shrink-0 items-center justify-between gap-2">
                  <p className="text-xs font-medium text-mid-green">
                    Mapping POCs
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setAssignForm((current) => ({
                        ...current,
                        contacts: [...current.contacts, emptyPoc()],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-light-green/40 bg-white px-2 py-1 text-[11px] font-medium hover:bg-light-green/15"
                  >
                    <Plus className="h-3 w-3" strokeWidth={1.6} />
                    Add
                  </button>
                </div>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-0.5">
                  {assignForm.contacts.map((contact, index) => (
                    <div
                      key={index}
                      className="rounded-lg border border-light-green/30 bg-white p-3"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-mid-green">
                          POC {index + 1}
                        </p>
                        {assignForm.contacts.length > 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setAssignForm((current) => ({
                                ...current,
                                contacts: current.contacts.filter(
                                  (_, contactIndex) => contactIndex !== index
                                ),
                              }))
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-mid-green hover:bg-light-green/20"
                            aria-label="Remove POC"
                          >
                            <Trash2
                              className="h-3.5 w-3.5"
                              strokeWidth={1.6}
                            />
                          </button>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        <input
                          value={contact.name}
                          onChange={(event) =>
                            updateAssignPoc(index, {
                              name: event.target.value,
                            })
                          }
                          placeholder="Name"
                          className="h-8 w-full rounded-lg border border-light-green/40 bg-white px-2.5 text-xs outline-none focus:border-mid-green"
                        />
                        <input
                          value={contact.role}
                          onChange={(event) =>
                            updateAssignPoc(index, {
                              role: event.target.value,
                            })
                          }
                          placeholder="Role"
                          className="h-8 w-full rounded-lg border border-light-green/40 bg-white px-2.5 text-xs outline-none focus:border-mid-green"
                        />
                        <input
                          type="email"
                          value={contact.email}
                          onChange={(event) =>
                            updateAssignPoc(index, {
                              email: event.target.value,
                            })
                          }
                          placeholder="Email"
                          className="h-8 w-full rounded-lg border border-light-green/40 bg-white px-2.5 text-xs outline-none focus:border-mid-green"
                        />
                        <input
                          value={contact.phone}
                          onChange={(event) =>
                            updateAssignPoc(index, {
                              phone: event.target.value,
                            })
                          }
                          placeholder="Phone"
                          className="h-8 w-full rounded-lg border border-light-green/40 bg-white px-2.5 text-xs outline-none focus:border-mid-green"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default function AdminVendorsPage() {
  return (
    <Suspense fallback={<AppPageSkeleton variant="table" />}>
      <AdminVendorsPageInner />
    </Suspense>
  );
}
