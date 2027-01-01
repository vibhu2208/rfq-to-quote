"use client";

import Papa from "papaparse";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Upload } from "lucide-react";
import {
  ModalField,
  TelemarketingModal,
  modalFieldClass,
  modalPrimaryButtonClass,
  modalSecondaryButtonClass,
} from "@/components/telemarketing/telemarketing-modal";
import {
  EMPTY_NEW_CONTACT,
  NewContactCard,
  type NewContactDraft,
} from "@/components/telemarketing/new-contact-card";
import { mapImportRow, summarizeImportRows } from "@/lib/telemarketing/import-preview";
import { TelemarketingContactDrawer } from "@/components/telemarketing/telemarketing-contact-drawer";
import { CallStatusProcessBar } from "@/components/telemarketing/call-status-process-bar";
import { TelemarketingPagination } from "@/components/telemarketing/telemarketing-pagination";
import {
  TelemarketingToolbar,
  type TelemarketingToolbarFilters,
} from "@/components/telemarketing/telemarketing-toolbar";
import {
  TelemarketingContactRow,
  contactDisplayLabel,
  type TelemarketingContactRowData,
  type TelemarketingContactRowHandlers,
} from "@/components/telemarketing/telemarketing-contact-row";
import { TelemarketingContactCard } from "@/components/telemarketing/telemarketing-contact-card";
import {
  AlternativeDraftRow,
  type AlternativeDraft,
} from "@/components/telemarketing/alternative-draft-row";
import { callbackBadge, endOfLocalDay } from "@/lib/telemarketing/callback-badge";
import {
  telemarketingPatchSuccessMessage,
  telemarketingStatusUpdatedMessage,
} from "@/lib/telemarketing/constants";
import type { TelemarketingCallStatus } from "@prisma/client";
import { useToast } from "@/components/app-toast";
import { CallbackDueModal } from "@/components/telemarketing/callback-due-modal";
import { ConfirmModal } from "@/components/telemarketing/confirm-modal";
import { useTelemarketingChrome } from "@/components/telemarketing/telemarketing-chrome";
import { partitionTelemarketingTags } from "@/lib/telemarketing/tag-groups";
import { telemarketingTagFacetSearchParams } from "@/lib/telemarketing/tag-facets";
import {
  contactRequiresPhoneOrEmail,
  validateEmailInput,
  validateContactNameInput,
  validatePhoneInput,
} from "@/lib/telemarketing/validation";
import {
  telemarketingNewContactsHaveInvalidFields,
  telemarketingNewContactsRowErrorsByIndex,
  telemarketingNewContactsSubmissionErrors,
} from "@/lib/telemarketing/new-contact-validation";
import {
  downloadTelemarketingSampleCsv,
  telemarketingCsvColumnSpecLines,
} from "@/lib/telemarketing/telemarketing-csv-sample";
import {
  buildTelemarketingListCommittedSearch,
  parseTelemarketingListUrlState,
  shouldResetTelemarketingPageOnListQueryChange,
  shouldResetTelemarketingPageOnSearch,
  telemarketingAddressBarSearch,
  telemarketingListUrlPath,
  telemarketingListUrlParamsFromFilters,
  telemarketingPageFromSearchParams,
} from "@/lib/telemarketing/list-url";
import { useListSearchParamsSync } from "@/lib/use-list-search-params-sync";
import { oneBasedListPageSlice } from "@/lib/products-list-url";
import { useSyncOneBasedListPageUrl } from "@/lib/use-sync-list-page-url";
import { telemarketingListFiltersActive } from "@/lib/telemarketing/list-empty";

const IMPORT_FIELD_LABELS: Record<"name" | "company" | "role" | "phone" | "email", string> = {
  name: "Name",
  company: "Company",
  role: "Role / board",
  phone: "Phone",
  email: "Email",
};

type SortColumn = "createdAt" | "company" | "name" | "callStatus";

type UserRef = { id: string; name: string; email: string };

type ContactRow = TelemarketingContactRowData;

function reminderClock() {
  const now = new Date();
  return { nowMs: now.getTime(), endOfDayMs: endOfLocalDay(now).getTime() };
}

type TagOption = { tag: string; count: number };

const PAGE_SIZE = 50;

export function TelemarketingWorkbench() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { setDrawerOpen } = useTelemarketingChrome();
  const [items, setItems] = useState<ContactRow[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [tagOptions, setTagOptions] = useState<TagOption[]>([]);
  const [districtOptions, setDistrictOptions] = useState<TagOption[]>([]);
  const [users, setUsers] = useState<UserRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [listFetching, setListFetching] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const initialUrlFilters = parseTelemarketingListUrlState(searchParams);
  const [qInput, setQInput] = useState(() => initialUrlFilters.q);
  const [qDebounced, setQDebounced] = useState(() => initialUrlFilters.q.trim());
  const searchParamsForQRef = useRef(searchParams);
  const qDebouncedRef = useRef(qDebounced);
  const qInputRef = useRef(qInput);
  const qDebouncedForSyncRef = useRef(qDebounced);
  const pageFromUrlForSyncRef = useRef(initialUrlFilters.page);
  const [status, setStatus] = useState(() => initialUrlFilters.status);
  const [source, setSource] = useState(() => initialUrlFilters.source);
  const [view, setView] = useState<"active" | "archived">(() => initialUrlFilters.view);
  const [assignee, setAssignee] = useState(() => initialUrlFilters.assignee);
  const [districtTag, setDistrictTag] = useState(() => initialUrlFilters.districtTag);
  const [boardTag, setBoardTag] = useState(() => initialUrlFilters.boardTag);
  const [otherTag, setOtherTag] = useState(() => initialUrlFilters.otherTag);
  const viewRef = useRef(view);
  const sourceRef = useRef(source);
  const assigneeRef = useRef(assignee);
  const districtTagRef = useRef(districtTag);
  const boardTagRef = useRef(boardTag);
  const otherTagRef = useRef(otherTag);
  const statusRef = useRef(status);
  const [altDraftErrors, setAltDraftErrors] = useState<Record<string, string>>({});
  const [sortBy, setSortBy] = useState<SortColumn>("createdAt");
  const [sortAsc, setSortAsc] = useState(false);
  const [addressBarSearch, setAddressBarSearch] = useState<string | null>(null);

  useEffect(() => {
    searchParamsForQRef.current = searchParams;
    qInputRef.current = qInput;
    qDebouncedForSyncRef.current = qDebounced;
    qDebouncedRef.current = qDebounced;
    viewRef.current = view;
    sourceRef.current = source;
    assigneeRef.current = assignee;
    districtTagRef.current = districtTag;
    boardTagRef.current = boardTag;
    otherTagRef.current = otherTag;
    statusRef.current = status;
  });

  useEffect(() => {
    setAddressBarSearch(searchParams.toString());
  }, [searchParams]);

  useEffect(() => {
    function onPop() {
      const bar = telemarketingAddressBarSearch();
      setAddressBarSearch(bar);
      const parsed = parseTelemarketingListUrlState(new URLSearchParams(bar));
      setQInput(parsed.q);
      const trimmed = parsed.q.trim();
      setQDebounced(trimmed);
      qDebouncedRef.current = trimmed;
      setView(parsed.view);
      setSource(parsed.source);
      setAssignee(parsed.assignee);
      setDistrictTag(parsed.districtTag);
      setBoardTag(parsed.boardTag);
      setOtherTag(parsed.otherTag);
      setStatus(parsed.status);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const pageFromUrl = useMemo(
    () =>
      telemarketingPageFromSearchParams(
        new URLSearchParams(addressBarSearch ?? searchParams.toString())
      ),
    [addressBarSearch, searchParams]
  );

  useEffect(() => {
    pageFromUrlForSyncRef.current = pageFromUrl;
  }, [pageFromUrl]);

  const noteListUrlWrite = useListSearchParamsSync<
    ReturnType<typeof parseTelemarketingListUrlState>
  >({
    searchParams,
    parseFromUrl: parseTelemarketingListUrlState,
    applyFromUrl: useCallback((parsed) => {
      setQInput(parsed.q);
      const trimmed = parsed.q.trim();
      setQDebounced(trimmed);
      qDebouncedRef.current = trimmed;
      setView(parsed.view);
      setSource(parsed.source);
      setAssignee(parsed.assignee);
      setDistrictTag(parsed.districtTag);
      setBoardTag(parsed.boardTag);
      setOtherTag(parsed.otherTag);
      setStatus(parsed.status);
    }, []),
    buildCommittedSearch: useCallback(
      () =>
        buildTelemarketingListCommittedSearch({
          q: qDebouncedForSyncRef.current,
          page: pageFromUrlForSyncRef.current,
          view: viewRef.current,
          status: statusRef.current,
          source: sourceRef.current,
          assignee: assigneeRef.current,
          districtTag: districtTagRef.current,
          boardTag: boardTagRef.current,
          otherTag: otherTagRef.current,
        }),
      []
    ),
    isQueryDebounceActive: useCallback(
      () => qInputRef.current.trim() !== qDebouncedForSyncRef.current,
      []
    ),
  });

  const commitTelemarketingListUrl = useCallback(
    (pageOneBased: number) => {
      const params = telemarketingListUrlParamsFromFilters({
        q: qDebouncedRef.current,
        view: viewRef.current,
        status: statusRef.current,
        source: sourceRef.current,
        assignee: assigneeRef.current,
        districtTag: districtTagRef.current,
        boardTag: boardTagRef.current,
        otherTag: otherTagRef.current,
        page: pageOneBased,
      });
      noteListUrlWrite(params);
      setAddressBarSearch(params.toString());
      router.replace(telemarketingListUrlPath(params), { scroll: false });
    },
    [router, noteListUrlWrite]
  );

  const skipFilterUrlSyncRef = useRef(true);
  const filterUrlSyncKey = `${view}|${status}|${source}|${assignee}|${districtTag}|${boardTag}|${otherTag}`;
  useEffect(() => {
    if (skipFilterUrlSyncRef.current) {
      skipFilterUrlSyncRef.current = false;
      return;
    }
    commitTelemarketingListUrl(1);
  }, [filterUrlSyncKey, commitTelemarketingListUrl]);

  const fetchGenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const [callbackPrompt, setCallbackPrompt] = useState<{ contactId: string; label: string } | null>(
    null
  );
  const [confirmAction, setConfirmAction] = useState<{
    type: "lead" | "archive" | "unarchive";
    contactId: string;
    label: string;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [newFormErrors, setNewFormErrors] = useState<Record<number, string>>({});
  const [newSubmitting, setNewSubmitting] = useState(false);
  const [total, setTotal] = useState(0);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, ContactRow[]>>({});
  const [altDraft, setAltDraft] = useState<Record<string, AlternativeDraft>>({});
  const [clock, setClock] = useState(reminderClock);
  const [newOpen, setNewOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importStep, setImportStep] = useState<1 | 2 | 3>(1);
  const [importRows, setImportRows] = useState<Record<string, string>[]>([]);
  const [importHeaders, setImportHeaders] = useState<string[]>([]);
  const [importMapping, setImportMapping] = useState({
    name: "",
    company: "",
    role: "",
    phone: "",
    email: "",
  });
  const [importAssignee, setImportAssignee] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [importDragOver, setImportDragOver] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [newContacts, setNewContacts] = useState<NewContactDraft[]>([{ ...EMPTY_NEW_CONTACT }]);
  const newContactsInvalid = useMemo(
    () => telemarketingNewContactsHaveInvalidFields(newContacts),
    [newContacts]
  );
  const newContactFieldErrors = useMemo(
    () => telemarketingNewContactsRowErrorsByIndex(newContacts),
    [newContacts]
  );
  const importSummary = useMemo(
    () => summarizeImportRows(importRows, importMapping),
    [importRows, importMapping]
  );

  const listFiltersActive = useMemo(
    () =>
      telemarketingListFiltersActive({
        q: qDebounced,
        status,
        source,
        view,
        assignee,
        districtTag,
        boardTag,
        otherTag,
      }),
    [qDebounced, status, source, view, assignee, districtTag, boardTag, otherTag]
  );

  const clearListFilters = useCallback(() => {
    setQInput("");
    setQDebounced("");
    qDebouncedRef.current = "";
    setStatus("ALL");
    setSource("ALL");
    setView("active");
    setAssignee("ALL");
    setDistrictTag("ALL");
    setBoardTag("ALL");
    setOtherTag("ALL");
    commitTelemarketingListUrl(1);
  }, [commitTelemarketingListUrl]);

  useEffect(() => {
    qDebouncedRef.current = qDebounced;
  }, [qDebounced]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = qInput.trim();
      const previous = qDebouncedRef.current;
      setQDebounced(next);
      qDebouncedRef.current = next;
      if (shouldResetTelemarketingPageOnSearch(previous, next)) {
        commitTelemarketingListUrl(1);
      }
    }, 300);
    return () => window.clearTimeout(handle);
  }, [qInput, commitTelemarketingListUrl]);

  const listQueryBase = useMemo(() => {
    const p = new URLSearchParams();
    if (qDebounced) p.set("q", qDebounced);
    if (status !== "ALL") p.set("status", status);
    if (source !== "ALL") p.set("source", source);
    if (assignee !== "ALL") p.set("assignee", assignee === "UNASSIGNED" ? "unassigned" : assignee);
    if (districtTag !== "ALL") {
      p.set("district", districtTag);
    } else if (boardTag !== "ALL") {
      p.set("tag", boardTag);
    } else if (otherTag !== "ALL") {
      p.set("tag", otherTag);
    }
    p.set("view", view);
    p.set("sort", sortAsc ? "asc" : "desc");
    p.set("sortBy", sortBy);
    p.set("take", String(PAGE_SIZE));
    return p.toString();
  }, [
    qDebounced,
    status,
    source,
    view,
    assignee,
    districtTag,
    boardTag,
    otherTag,
    sortAsc,
    sortBy,
  ]);

  const tagFacetQuery = useMemo(
    () => telemarketingTagFacetSearchParams(new URLSearchParams(listQueryBase)).toString(),
    [listQueryBase]
  );

  const initialLoadedRef = useRef(false);

  const listPending = loading || listFetching || !initialLoaded;
  const { page: listPageOneBased } = useMemo(
    () =>
      oneBasedListPageSlice({
        page: pageFromUrl,
        total,
        pageSize: PAGE_SIZE,
      }),
    [pageFromUrl, total]
  );
  const page = listPageOneBased - 1;

  const writePageOneBasedToUrl = useCallback(
    (oneBased: number, navigation: "push" | "replace") => {
      const params = telemarketingListUrlParamsFromFilters({
        q: qDebouncedRef.current,
        view: viewRef.current,
        status: statusRef.current,
        source: sourceRef.current,
        assignee: assigneeRef.current,
        districtTag: districtTagRef.current,
        boardTag: boardTagRef.current,
        otherTag: otherTagRef.current,
        page: oneBased,
      });
      noteListUrlWrite(params);
      setAddressBarSearch(params.toString());
      const path = telemarketingListUrlPath(params);
      if (navigation === "push") router.push(path, { scroll: false });
      else router.replace(path, { scroll: false });
    },
    [router, noteListUrlWrite]
  );

  const replacePageOneBased = useCallback(
    (oneBased: number) => writePageOneBasedToUrl(oneBased, "replace"),
    [writePageOneBasedToUrl]
  );

  const pushPageOneBased = useCallback(
    (oneBased: number) => writePageOneBasedToUrl(oneBased, "push"),
    [writePageOneBasedToUrl]
  );

  const pageParamRaw = useMemo(() => {
    const params = new URLSearchParams(
      addressBarSearch ?? searchParams.toString()
    );
    return params.get("page");
  }, [addressBarSearch, searchParams]);

  useSyncOneBasedListPageUrl({
    pageParamRaw,
    pageFromUrl,
    total,
    pageSize: PAGE_SIZE,
    pending: listPending,
    listReady: initialLoaded,
    replacePage: replacePageOneBased,
  });

  const loadContactsPage = useCallback(
    async (skip: number) => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      const gen = ++fetchGenRef.current;

      if (!initialLoadedRef.current) setLoading(true);
      else setListFetching(true);

      try {
        const nextClock = reminderClock();
        const params = new URLSearchParams(listQueryBase);
        params.set("skip", String(skip));
        params.set("remindersDueBefore", new Date(nextClock.endOfDayMs).toISOString());
        const [listRes, usersRes, tagsRes, districtsRes] = await Promise.all([
          fetch(`/api/telemarketing/contacts?${params}`, { signal: ac.signal }),
          fetch("/api/leads/users", { signal: ac.signal }),
          fetch(`/api/telemarketing/tags?${tagFacetQuery}`, { signal: ac.signal }),
          fetch(`/api/telemarketing/districts?${tagFacetQuery}`, { signal: ac.signal }),
        ]);
        if (gen !== fetchGenRef.current) return;

        const list = await listRes.json();
        const usersData = await usersRes.json();
        const tagsData = await tagsRes.json();
        const districtsData = await districtsRes.json();
        const nextItems: ContactRow[] = list.items || [];
        const nextTotal = list.total || 0;

        setItems(nextItems);
        setClock(nextClock);
        setStatusCounts(list.statusCounts || {});
        setTotal(nextTotal);
        setUsers(usersData.items || []);
        setTagOptions(tagsData.tags || []);
        setDistrictOptions(
          Array.isArray(districtsData.districts) ? districtsData.districts : []
        );
        initialLoadedRef.current = true;
        setInitialLoaded(true);
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        throw e;
      } finally {
        if (gen === fetchGenRef.current) {
          setLoading(false);
          setListFetching(false);
        }
      }
    },
    [listQueryBase, tagFacetQuery]
  );

  const prevListQueryBaseRef = useRef(listQueryBase);
  useEffect(() => {
    if (
      !shouldResetTelemarketingPageOnListQueryChange(
        prevListQueryBaseRef.current,
        listQueryBase
      )
    ) {
      return;
    }
    prevListQueryBaseRef.current = listQueryBase;
    initialLoadedRef.current = false;
    setInitialLoaded(false);
    const params = telemarketingListUrlParamsFromFilters({
      q: qDebouncedRef.current,
      view: viewRef.current,
      status: statusRef.current,
      source: sourceRef.current,
      assignee: assigneeRef.current,
      districtTag: districtTagRef.current,
      boardTag: boardTagRef.current,
      otherTag: otherTagRef.current,
      page: pageFromUrlForSyncRef.current,
    });
    if (params.has("page")) {
      commitTelemarketingListUrl(1);
    }
  }, [listQueryBase, commitTelemarketingListUrl]);

  useEffect(() => {
    const skip = Math.max(0, pageFromUrl - 1) * PAGE_SIZE;
    void loadContactsPage(skip);
  }, [pageFromUrl, listQueryBase, loadContactsPage]);

  function toggleSort(column: SortColumn) {
    if (sortBy === column) setSortAsc((v) => !v);
    else {
      setSortBy(column);
      setSortAsc(false);
    }
  }

  const searchFiltersActive =
    Boolean(qDebounced) ||
    source !== "ALL" ||
    assignee !== "ALL" ||
    districtTag !== "ALL" ||
    boardTag !== "ALL" ||
    otherTag !== "ALL";

  function emptyTableMessage() {
    if (view === "archived") return "No archived contacts";
    if (searchFiltersActive) return "No contacts match your search";
    if (status !== "ALL") return "No contacts in this status";
    return "No contacts yet";
  }

  const refreshList = useCallback(() => {
    replacePageOneBased(1);
    void loadContactsPage(0);
  }, [replacePageOneBased, loadContactsPage]);

  const refreshContactsOnly = useCallback(async () => {
    const nextClock = reminderClock();
    const params = new URLSearchParams(listQueryBase);
    params.set("skip", String(page * PAGE_SIZE));
    params.set("remindersDueBefore", new Date(nextClock.endOfDayMs).toISOString());
    const listRes = await fetch(`/api/telemarketing/contacts?${params}`, {
      cache: "no-store",
    });
    if (!listRes.ok) {
      toast("Could not refresh contacts", "error");
      return;
    }
    const list = await listRes.json();
    setItems(list.items || []);
    setClock(nextClock);
    setStatusCounts(list.statusCounts || {});
    setTotal(list.total || 0);
  }, [listQueryBase, page, toast]);

  const { board: boardTags, other: otherTags } = useMemo(
    () => partitionTelemarketingTags(tagOptions),
    [tagOptions]
  );
  const districtTags = districtOptions;

  const openDrawer = useCallback(
    (id: string) => {
      setDrawerId(id);
      setDrawerOpen(true);
    },
    [setDrawerOpen]
  );

  const closeDrawer = useCallback(() => {
    setDrawerId(null);
    setDrawerOpen(false);
  }, [setDrawerOpen]);

  async function patchField(id: string, field: string, value: string) {
    let patchValue = value;
    if (field === "name") {
      const v = validateContactNameInput(value);
      if (!v.ok) {
        toast(v.error, "error");
        throw new Error(v.error);
      }
      patchValue = v.value;
    }
    if (field === "phone") {
      const v = validatePhoneInput(value);
      if (!v.ok) {
        toast(v.error, "error");
        throw new Error(v.error);
      }
      patchValue = v.value;
    }
    if (field === "email") {
      const v = validateEmailInput(value);
      if (!v.ok) {
        toast(v.error, "error");
        throw new Error(v.error);
      }
      patchValue = v.value;
    }
    const savingId = toast.saving();
    let settled = false;
    try {
      const res = await fetch(`/api/telemarketing/contacts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: patchValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Update failed";
        toast.settle(savingId, msg, "error");
        settled = true;
        throw new Error(msg);
      }
      const stored =
        field === "phone" || field === "email" || field === "name"
          ? patchValue
          : value.trim();
      setItems((rows) =>
        rows.map((r) => (r.id === id ? { ...r, [field]: stored } : r))
      );
      toast.settle(savingId, telemarketingPatchSuccessMessage({ [field]: stored }), "success");
      settled = true;
    } catch (error) {
      if (!settled) toast.settle(savingId, "Update failed", "error");
      throw error;
    }
  }

  async function patchStatus(
    id: string,
    callStatus: TelemarketingCallStatus,
    callbackDueAt?: string
  ) {
    const body: Record<string, unknown> = { callStatus };
    if (callbackDueAt) body.callbackDueAt = callbackDueAt;
    const savingId = toast.saving();
    try {
      const res = await fetch(`/api/telemarketing/contacts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.settle(savingId, "Could not update status", "error");
        return;
      }
      if (data.leadNumber) {
        toast.settle(savingId, `Lead ${data.leadNumber} created`, "success");
      } else {
        toast.settle(savingId, telemarketingStatusUpdatedMessage(callStatus), "success");
      }
      setItems((rows) => rows.map((r) => (r.id === id ? { ...r, callStatus } : r)));
      refreshList();
    } catch {
      toast.settle(savingId, "Could not update status", "error");
    }
  }

  function handleStatusPick(row: ContactRow, next: TelemarketingCallStatus) {
    if (next === "CALL_BACK_REQUESTED") {
      setCallbackPrompt({
        contactId: row.id,
        label: row.name || row.company || row.phone || "Contact",
      });
      return false;
    }
  }

  async function patchAssignee(contactId: string, assignedToUserId: string | null) {
    const savingId = toast.saving();
    try {
      const res = await fetch(`/api/telemarketing/contacts/${contactId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignedToUserId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.settle(
          savingId,
          typeof data.error === "string" ? data.error : "Could not update assignee",
          "error"
        );
        return;
      }
      toast.settle(savingId, "Assignee updated", "success");
      refreshList();
    } catch {
      toast.settle(savingId, "Could not update assignee", "error");
    }
  }

  function requestMoveToLead(row: ContactRow) {
    setConfirmAction({
      type: "lead",
      contactId: row.id,
      label: row.name || row.company || row.phone || "this contact",
    });
  }

  function requestArchive(row: ContactRow) {
    if (view === "archived") {
      setConfirmAction({
        type: "unarchive",
        contactId: row.id,
        label: row.name || row.company || row.phone || "this contact",
      });
      return;
    }
    setConfirmAction({
      type: "archive",
      contactId: row.id,
      label: row.name || row.company || row.phone || "this contact",
    });
  }

  async function runConfirmedAction() {
    if (!confirmAction) return;
    setConfirmBusy(true);
    const savingId = toast.saving();
    try {
      if (confirmAction.type === "lead") {
        const res = await fetch(`/api/telemarketing/contacts/${confirmAction.contactId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ moveToLead: true }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.settle(
            savingId,
            typeof data.error === "string" ? data.error : "Could not move to lead",
            "error"
          );
          return;
        }
        toast.settle(
          savingId,
          telemarketingPatchSuccessMessage({ moveToLead: true }, data.leadNumber),
          "success"
        );
      } else if (confirmAction.type === "archive") {
        const res = await fetch(`/api/telemarketing/contacts/${confirmAction.contactId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ archive: true }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          toast.settle(
            savingId,
            typeof data.error === "string" ? data.error : "Could not archive",
            "error"
          );
          return;
        }
        toast.settle(savingId, "Contact archived", "success");
      } else {
        const res = await fetch(`/api/telemarketing/contacts/${confirmAction.contactId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ archive: false }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          toast.settle(
            savingId,
            typeof data.error === "string" ? data.error : "Could not restore",
            "error"
          );
          return;
        }
        toast.settle(savingId, "Contact restored", "success");
      }
      setConfirmAction(null);
      refreshList();
    } catch {
      toast.settle(savingId, "Update failed", "error");
    } finally {
      setConfirmBusy(false);
    }
  }

  async function toggleExpand(parent: ContactRow) {
    if (expanded[parent.id]) {
      setExpanded((e) => {
        const next = { ...e };
        delete next[parent.id];
        return next;
      });
      return;
    }
    const res = await fetch(`/api/telemarketing/contacts?primaryContactId=${parent.id}`);
    const data = await res.json();
    setExpanded((e) => ({ ...e, [parent.id]: data.items || [] }));
  }

  async function saveAlternative(primaryId: string) {
    const draft = altDraft[primaryId];
    if (!draft) return;
    if (!contactRequiresPhoneOrEmail(draft.phone, draft.email)) {
      const msg = "Phone or email is required";
      setAltDraftErrors((e) => ({ ...e, [primaryId]: msg }));
      return;
    }
    const phoneV = validatePhoneInput(draft.phone);
    if (!phoneV.ok) {
      setAltDraftErrors((e) => ({ ...e, [primaryId]: phoneV.error }));
      return;
    }
    const emailV = validateEmailInput(draft.email);
    if (!emailV.ok) {
      setAltDraftErrors((e) => ({ ...e, [primaryId]: emailV.error }));
      return;
    }
    setAltDraftErrors((e) => {
      const next = { ...e };
      delete next[primaryId];
      return next;
    });
    const savingId = toast.saving();
    try {
      const res = await fetch(`/api/telemarketing/contacts/${primaryId}/alternatives`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.settle(
          savingId,
          typeof data.error === "string" ? data.error : "Could not add contact",
          "error"
        );
        return;
      }
      setAltDraft((d) => {
        const next = { ...d };
        delete next[primaryId];
        return next;
      });
      const listRes = await fetch(`/api/telemarketing/contacts?primaryContactId=${primaryId}`);
      const listData = await listRes.json();
      setExpanded((e) => ({ ...e, [primaryId]: listData.items || [] }));
      refreshList();
      toast.settle(savingId, "Alternative contact added", "success");
    } catch {
      toast.settle(savingId, "Could not add contact", "error");
    }
  }

  async function submitNewContacts() {
    const localErrors = telemarketingNewContactsSubmissionErrors(newContacts);
    setNewFormErrors(localErrors);
    if (Object.keys(localErrors).length > 0) return;

    setNewSubmitting(true);
    const savingId = toast.saving();
    try {
      const contacts = newContacts.map((c) => ({
        ...c,
        assignedToUserId: c.assignedToUserId || null,
      }));
      const res = await fetch("/api/telemarketing/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contacts }),
      });
      const data = await res.json();
      if (!res.ok) {
        const apiMessage =
          typeof data.error === "string" ? data.error : "Could not create contacts";
        if (res.status === 409) {
          const idx = typeof data.index === "number" ? data.index : 0;
          setNewFormErrors({ [idx]: apiMessage });
        }
        toast.settle(savingId, apiMessage, "error");
        return;
      }
      const apiErrors = (data.errors || []) as { index: number; error: string }[];
      if (apiErrors.length) {
        const mapped: Record<number, string> = {};
        for (const err of apiErrors) mapped[err.index] = err.error;
        setNewFormErrors(mapped);
        if (!data.createdIds?.length) {
          toast.settle(savingId, apiErrors[0]?.error || "Could not create contacts", "error");
          return;
        }
      }
      if (!data.createdIds?.length) {
        toast.settle(savingId, "No contacts were created", "error");
        return;
      }
      setNewOpen(false);
      setNewFormErrors({});
      setNewContacts([{ ...EMPTY_NEW_CONTACT }]);
      const createdRows = (data.created || []) as ContactRow[];
      const canPrepend =
        view === "active" &&
        page === 0 &&
        !searchFiltersActive &&
        createdRows.length > 0;
      if (canPrepend) {
        setItems((prev) => {
          const seen = new Set(prev.map((row) => row.id));
          const fresh = createdRows.filter((row) => !seen.has(row.id));
          return [...fresh, ...prev];
        });
        setTotal((value) => value + createdRows.length);
        setStatusCounts((prev) => {
          const next: Record<string, number> = {
            ...prev,
            ALL: (prev.ALL || 0) + createdRows.length,
          };
          for (const row of createdRows) {
            next[row.callStatus] = (next[row.callStatus] || 0) + 1;
          }
          return next;
        });
      } else {
        await refreshContactsOnly();
      }
      toast.settle(savingId, "Contact(s) added", "success");
    } catch {
      toast.settle(savingId, "Could not create contacts", "error");
    } finally {
      setNewSubmitting(false);
    }
  }

  function onImportFile(file: File) {
    void file.text().then((text) => {
      const parsed = Papa.parse<Record<string, string>>(text, {
        header: true,
        skipEmptyLines: true,
      });
      const headers = parsed.meta.fields?.filter(Boolean) as string[] | undefined;
      setImportHeaders(headers || []);
      setImportRows(parsed.data);
      const guess = (keys: string[]) =>
        headers?.find((h) => keys.some((k) => h.toLowerCase().includes(k))) || "";
      setImportMapping({
        name: guess(["name", "contact"]),
        company: guess(["company"]),
        role: guess(["role", "designation"]),
        phone: guess(["phone", "mobile"]),
        email: guess(["email"]),
      });
      setImportStep(2);
    });
  }

  function acceptImportFile(file: File) {
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      toast("Please choose a .csv file", "error");
      return;
    }
    setImportFileName(file.name);
    onImportFile(file);
  }

  function closeImport() {
    if (importBusy) return;
    setImportOpen(false);
    setImportStep(1);
    setImportRows([]);
    setImportHeaders([]);
    setImportFileName("");
    setImportDragOver(false);
  }

  async function runImport() {
    setImportBusy(true);
    const savingId = toast.saving("Saving…");
    try {
      const res = await fetch("/api/telemarketing/contacts/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: importRows,
          mapping: importMapping,
          assignedToUserId: importAssignee || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.settle(
          savingId,
          typeof data.error === "string" ? data.error : "Import failed",
          "error"
        );
        return;
      }
      const created = Array.isArray(data.created) ? data.created.length : 0;
      const total = typeof data.total === "number" ? data.total : importRows.length;
      const skipped = Array.isArray(data.errors) ? data.errors.length : 0;
      toast.settle(
        savingId,
        `Imported ${created} of ${total} contacts${skipped ? ` · ${skipped} skipped` : ""}`,
        created > 0 ? "success" : "error"
      );
    } catch {
      toast.settle(savingId, "Import failed", "error");
    } finally {
      setImportBusy(false);
    }
    setImportOpen(false);
    setImportStep(1);
    setImportRows([]);
    setImportHeaders([]);
    setImportFileName("");
    refreshList();
  }

  function closeNewContacts() {
    if (newSubmitting) return;
    setNewOpen(false);
    setNewFormErrors({});
  }

  function updateNewContact(index: number, field: keyof NewContactDraft, value: string) {
    setNewContacts((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
    if (newFormErrors[index]) {
      setNewFormErrors((errs) => {
        const copy = { ...errs };
        delete copy[index];
        return copy;
      });
    }
  }

  function removeNewContact(index: number) {
    setNewContacts((rows) => rows.filter((_, i) => i !== index));
    setNewFormErrors({});
  }

  const rowHandlers: TelemarketingContactRowHandlers = {
    onOpen: openDrawer,
    onToggleExpand: (row) => void toggleExpand(row),
    onAddAlternative: (row) =>
      setAltDraft((d) => ({
        ...d,
        [row.id]: d[row.id] || { name: "", phone: "", email: "", role: "" },
      })),
    onPatchField: patchField,
    onStatusBefore: handleStatusPick,
    onStatusChange: patchStatus,
    onMoveToLead: requestMoveToLead,
    onArchive: requestArchive,
    onAssign: (id, userId) => void patchAssignee(id, userId),
  };

  const toolbarFilters: TelemarketingToolbarFilters = {
    view,
    source,
    assignee,
    districtTag,
    boardTag,
    otherTag,
  };

  function setToolbarFilter(key: keyof TelemarketingToolbarFilters, value: string) {
    switch (key) {
      case "view":
        setView(value as "active" | "archived");
        break;
      case "source":
        setSource(value);
        break;
      case "assignee":
        setAssignee(value);
        break;
      case "districtTag":
        setDistrictTag(value);
        if (value !== "ALL") {
          setBoardTag("ALL");
          setOtherTag("ALL");
        }
        break;
      case "boardTag":
        setBoardTag(value);
        if (value !== "ALL") {
          setDistrictTag("ALL");
          setOtherTag("ALL");
        }
        break;
      case "otherTag":
        setOtherTag(value);
        if (value !== "ALL") {
          setDistrictTag("ALL");
          setBoardTag("ALL");
        }
        break;
    }
  }

  const badgeFor = (row: ContactRow) =>
    callbackBadge(row.reminders ?? [], clock.nowMs, clock.endOfDayMs);

  function discardAltDraft(id: string) {
    setAltDraft((d) => {
      const next = { ...d };
      delete next[id];
      return next;
    });
    setAltDraftErrors((e) => {
      const next = { ...e };
      delete next[id];
      return next;
    });
  }

  const showSkeleton = loading && items.length === 0;
  const showEmpty = !showSkeleton && items.length === 0 && !listFetching;

  const emptyState = (
    <div className="px-3 py-12 text-center">
      <p className="text-sm font-medium text-dark-primary">{emptyTableMessage()}</p>
      {listFiltersActive ? (
        <button
          type="button"
          className="mt-2 text-sm font-medium text-mid-green hover:underline"
          onClick={clearListFilters}
        >
          Clear filters
        </button>
      ) : view === "active" && status === "ALL" ? (
        <p className="mt-1 text-xs text-mid-green">Import a CSV or add contacts to start calling.</p>
      ) : null}
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
      <TelemarketingToolbar
        qInput={qInput}
        onQInput={setQInput}
        listFetching={listFetching}
        filters={toolbarFilters}
        onFilterChange={setToolbarFilter}
        onClearAll={clearListFilters}
        users={users}
        districtTags={districtTags}
        boardTags={boardTags}
        otherTags={otherTags}
        onImport={() => {
          setImportOpen(true);
          setImportStep(1);
        }}
        onNew={() => setNewOpen(true)}
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:rounded-xl md:border md:border-dark-primary/10 md:bg-white md:shadow-sm">
        <div className="shrink-0 overflow-x-auto pb-2 md:border-b md:border-dark-primary/8 md:p-1">
          <CallStatusProcessBar
            activeStatus={status}
            statusCounts={statusCounts}
            onSelect={(next) => {
              setStatus(next);
              replacePageOneBased(1);
            }}
            countsPending={!initialLoaded}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <div className="hidden min-w-[1080px] md:block">
            <table className="w-full table-fixed text-left">
              <thead className="sticky top-0 z-30 border-b border-dark-primary/10 bg-[#f7f8f7] text-[10px] font-semibold uppercase tracking-wide text-mid-green">
                <tr>
                  <th className="w-12 px-2 py-2.5">#</th>
                  <th className="w-[13rem] px-2 py-2.5">
                    <SortHeader label="Company" active={sortBy === "company"} asc={sortAsc} onClick={() => toggleSort("company")} />
                  </th>
                  <th className="w-[8.5rem] px-2 py-2.5">
                    <SortHeader label="Name" active={sortBy === "name"} asc={sortAsc} onClick={() => toggleSort("name")} />
                  </th>
                  <th className="w-[9rem] px-2 py-2.5">Phone</th>
                  <th className="w-[10rem] px-2 py-2.5">Email</th>
                  <th className="sticky right-[6.75rem] z-30 w-[11.75rem] border-l border-dark-primary/8 bg-[#f7f8f7] px-2 py-2.5 shadow-[-8px_0_12px_rgba(11,43,38,0.08)]">
                    <SortHeader label="Call status" active={sortBy === "callStatus"} asc={sortAsc} onClick={() => toggleSort("callStatus")} />
                  </th>
                  <th className="w-[8.5rem] px-2 py-2.5">Assigned to</th>
                  <th className="w-[6rem] px-2 py-2.5">
                    <SortHeader label="Added" active={sortBy === "createdAt"} asc={sortAsc} onClick={() => toggleSort("createdAt")} />
                  </th>
                  <th className="sticky right-0 z-30 w-[6.75rem] border-l border-dark-primary/8 bg-[#f7f8f7] px-2 py-2.5 shadow-[-8px_0_12px_rgba(11,43,38,0.08)]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {showSkeleton ? (
                  <TableSkeletonRows />
                ) : showEmpty ? (
                  <tr>
                    <td colSpan={9}>{emptyState}</td>
                  </tr>
                ) : (
                  items.flatMap((row, i) => {
                    const rows = [
                      <TelemarketingContactRow
                        key={row.id}
                        row={row}
                        serial={i + 1 + page * PAGE_SIZE}
                        expanded={Boolean(expanded[row.id])}
                        archivedView={view === "archived"}
                        users={users}
                        badge={badgeFor(row)}
                        handlers={rowHandlers}
                      />,
                    ];
                    const draft = altDraft[row.id];
                    if (draft) {
                      rows.push(
                        <AlternativeDraftRow
                          key={`${row.id}-draft`}
                          parentLabel={contactDisplayLabel(row)}
                          draft={draft}
                          error={altDraftErrors[row.id]}
                          onChange={(next) => setAltDraft((d) => ({ ...d, [row.id]: next }))}
                          onSave={() => void saveAlternative(row.id)}
                          onDiscard={() => discardAltDraft(row.id)}
                        />
                      );
                    }
                    for (const child of expanded[row.id] ?? []) {
                      rows.push(
                        <TelemarketingContactRow
                          key={child.id}
                          row={child}
                          serial={0}
                          child
                          expanded={false}
                          archivedView={view === "archived"}
                          users={users}
                          badge={badgeFor(child)}
                          handlers={rowHandlers}
                        />
                      );
                    }
                    return rows;
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="md:hidden">
            {showSkeleton ? (
              <ul className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <li key={i} className="h-32 animate-pulse rounded-xl bg-dark-secondary/10" />
                ))}
              </ul>
            ) : showEmpty ? (
              <div className="rounded-xl border border-dark-primary/8 bg-white">{emptyState}</div>
            ) : (
              <ul className="space-y-2 pb-2">
                {items.map((row) => (
                  <TelemarketingContactCard
                    key={row.id}
                    row={row}
                    badge={badgeFor(row)}
                    handlers={rowHandlers}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
        <TelemarketingPagination
          page={page}
          total={total}
          pageSize={PAGE_SIZE}
          loading={listFetching || loading}
          unknownTotal={!initialLoaded}
          onPageChange={(pageIndex) => pushPageOneBased(pageIndex + 1)}
        />
      </div>

      {callbackPrompt ? (
        <CallbackDueModal
          open
          contactLabel={callbackPrompt.label}
          onClose={() => setCallbackPrompt(null)}
          onConfirm={async (dueAtIso) => {
            await patchStatus(callbackPrompt.contactId, "CALL_BACK_REQUESTED", dueAtIso);
            setCallbackPrompt(null);
          }}
        />
      ) : null}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === "archive"
            ? "Archive contact?"
            : confirmAction?.type === "unarchive"
              ? "Restore contact?"
              : "Move to lead?"
        }
        description={
          confirmAction?.type === "archive"
            ? `Archive ${confirmAction.label}? They’ll move out of the active list and can be found under View: Archived.`
            : confirmAction?.type === "unarchive"
              ? `Restore ${confirmAction.label} to the active telemarketing list?`
              : `Create a lead from ${confirmAction?.label || "this contact"}? This moves them into Leads.`
        }
        confirmLabel={
          confirmAction?.type === "archive"
            ? "Archive"
            : confirmAction?.type === "unarchive"
              ? "Restore"
              : "Move to lead"
        }
        tone={confirmAction?.type === "archive" ? "danger" : "primary"}
        busy={confirmBusy}
        onClose={() => {
          if (!confirmBusy) setConfirmAction(null);
        }}
        onConfirm={runConfirmedAction}
      />

      {drawerId ? (
        <TelemarketingContactDrawer
          contactId={drawerId}
          users={users}
          onClose={closeDrawer}
          onUpdated={(patch) =>
            setItems((rows) =>
              rows.map((r) => (r.id === patch.id ? { ...r, ...patch } : r))
            )
          }
          onChanged={() => void refreshContactsOnly()}
        />
      ) : null}

      {newOpen ? (
        <TelemarketingModal
          title={newContacts.length > 1 ? `New contacts (${newContacts.length})` : "New contact"}
          description="Phone or email is required for each contact."
          onClose={closeNewContacts}
          dismissDisabled={newSubmitting}
          size="lg"
          footer={
            <>
              <button
                type="button"
                onClick={closeNewContacts}
                disabled={newSubmitting}
                className={modalSecondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={newSubmitting || newContactsInvalid}
                onClick={() => void submitNewContacts()}
                className={modalPrimaryButtonClass}
              >
                {newSubmitting
                  ? "Adding…"
                  : newContacts.length > 1
                    ? `Add ${newContacts.length} contacts`
                    : "Add contact"}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            {newContacts.map((c, i) => (
              <NewContactCard
                key={i}
                index={i}
                total={newContacts.length}
                value={c}
                users={users}
                fieldErrors={newContactFieldErrors[i]}
                error={
                  newFormErrors[i] &&
                  !newContactFieldErrors[i]?.phone &&
                  !newContactFieldErrors[i]?.name &&
                  !newContactFieldErrors[i]?.email
                    ? newFormErrors[i]
                    : undefined
                }
                onChange={(field, value) => updateNewContact(i, field, value)}
                onRemove={newContacts.length > 1 ? () => removeNewContact(i) : undefined}
              />
            ))}
            <button
              type="button"
              onClick={() => setNewContacts((rows) => [...rows, { ...EMPTY_NEW_CONTACT }])}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-dark-primary/20 py-2.5 font-medium text-mid-green hover:border-mid-green/40 hover:bg-light-green/10"
            >
              <Plus className="h-4 w-4" />
              <span className="text-[13px]">Add another contact</span>
            </button>
          </div>
        </TelemarketingModal>
      ) : null}

      {importOpen ? (
        <TelemarketingModal
          title="Import contacts"
          description={importFileName ? `From ${importFileName}` : "Upload a CSV with one contact per row."}
          steps={["Upload", "Map columns", "Review"]}
          currentStep={importStep - 1}
          onClose={closeImport}
          dismissDisabled={importBusy}
          size="lg"
          footer={
            importStep === 1 ? (
              <button type="button" onClick={closeImport} className={modalSecondaryButtonClass}>
                Cancel
              </button>
            ) : importStep === 2 ? (
              <>
                <button type="button" onClick={() => setImportStep(1)} className={modalSecondaryButtonClass}>
                  Back
                </button>
                <button
                  type="button"
                  disabled={!importMapping.phone && !importMapping.email}
                  onClick={() => setImportStep(3)}
                  className={modalPrimaryButtonClass}
                >
                  Review
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={importBusy}
                  onClick={() => setImportStep(2)}
                  className={modalSecondaryButtonClass}
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={importBusy || importSummary.importable === 0}
                  onClick={() => void runImport()}
                  className={modalPrimaryButtonClass}
                >
                  {importBusy
                    ? "Importing…"
                    : `Import ${importSummary.importable} contact${importSummary.importable === 1 ? "" : "s"}`}
                </button>
              </>
            )
          }
        >
          {importStep === 1 ? (
            <div className="space-y-4">
              <div className="rounded-lg bg-dark-secondary/[0.04] px-3 py-2 text-[11px] text-mid-green">
                {telemarketingCsvColumnSpecLines().map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <button
                  type="button"
                  className="mt-2 font-medium text-dark-primary underline underline-offset-2"
                  onClick={() => downloadTelemarketingSampleCsv()}
                >
                  Download sample CSV
                </button>
              </div>
              <ModalField label="Assign all imported contacts to">
                <select
                  className={modalFieldClass}
                  value={importAssignee}
                  onChange={(e) => setImportAssignee(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name || u.email}
                    </option>
                  ))}
                </select>
              </ModalField>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setImportDragOver(true);
                }}
                onDragLeave={() => setImportDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setImportDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) acceptImportFile(f);
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center transition ${
                  importDragOver
                    ? "border-mid-green bg-light-green/20"
                    : "border-dark-primary/15 bg-white hover:border-mid-green/40 hover:bg-light-green/10"
                }`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-light-green/30 text-dark-secondary">
                  <Upload className="h-5 w-5" />
                </span>
                <span className="text-sm font-medium text-dark-primary">
                  {importDragOver ? "Drop to upload" : "Drag a CSV here, or click to browse"}
                </span>
                <span className="text-xs text-mid-green">
                  Columns like Name, Company, Phone, Email are detected automatically.
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) acceptImportFile(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          ) : null}

          {importStep === 2 ? (
            <div className="space-y-3">
              <p className="text-[13px] text-mid-green">
                Match each contact field to a column from your file ({importRows.length} rows found).
              </p>
              <div className="divide-y divide-dark-primary/6 rounded-xl border border-dark-primary/8 bg-white">
                {(["name", "company", "role", "phone", "email"] as const).map((field) => (
                  <label key={field} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="flex min-w-0 flex-col text-[13px] font-medium text-dark-primary">
                      {IMPORT_FIELD_LABELS[field]}
                      {field === "phone" || field === "email" ? (
                        <span className="text-[11px] font-normal text-mid-green">phone or email</span>
                      ) : null}
                    </span>
                    <span className="w-[58%] max-w-[14rem] shrink-0">
                      <select
                        className={modalFieldClass}
                        value={importMapping[field]}
                        onChange={(e) => setImportMapping({ ...importMapping, [field]: e.target.value })}
                      >
                        <option value="">Don&apos;t import</option>
                        {importHeaders.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </span>
                  </label>
                ))}
              </div>
              {!importMapping.phone && !importMapping.email ? (
                <p className="text-[12px] text-rose-600">Map a phone or email column to continue.</p>
              ) : null}
            </div>
          ) : null}

          {importStep === 3 ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <SummaryStat label="Rows in file" value={importSummary.total} />
                <SummaryStat label="Will import" value={importSummary.importable} tone="good" />
                <SummaryStat label="Skipped" value={importSummary.skipped} tone={importSummary.skipped ? "warn" : undefined} />
              </div>
              {importSummary.skipped > 0 ? (
                <p className="text-[12px] text-mid-green">
                  Rows without a phone number or email are skipped.
                </p>
              ) : null}
              <div className="overflow-x-auto rounded-xl border border-dark-primary/8 bg-white">
                <table className="w-full text-left text-[12px]">
                  <thead className="bg-[#f7f8f7] text-[10px] font-semibold uppercase tracking-wide text-mid-green">
                    <tr>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Company</th>
                      <th className="px-3 py-2">Phone</th>
                      <th className="px-3 py-2">Email</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importRows.slice(0, 5).map((raw, i) => {
                      const row = mapImportRow(raw, importMapping);
                      const skipped = !row.phone && !row.email;
                      return (
                        <tr key={i} className={`border-t border-dark-primary/6 ${skipped ? "bg-rose-50/50 text-dark-primary/50" : ""}`}>
                          <td className="px-3 py-2">{row.name || "—"}</td>
                          <td className="px-3 py-2">{row.company || "—"}</td>
                          <td className="px-3 py-2 font-mono">{row.phone || "—"}</td>
                          <td className="px-3 py-2">
                            {skipped ? (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-rose-800">
                                Skipped
                              </span>
                            ) : (
                              row.email || "—"
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {importRows.length > 5 ? (
                  <p className="border-t border-dark-primary/6 px-3 py-2 text-[11px] text-mid-green">
                    Showing first 5 of {importRows.length} rows
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </TelemarketingModal>
      ) : null}
    </div>
  );
}

function SortHeader({
  label,
  active,
  asc,
  onClick,
}: {
  label: string;
  active: boolean;
  asc: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-dark-primary ${active ? "text-dark-primary" : ""}`}
      onClick={onClick}
    >
      {label}
      <span className="inline-block w-2 text-center" aria-hidden>
        {active ? (asc ? "↑" : "↓") : ""}
      </span>
    </button>
  );
}

function SummaryStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "good" | "warn";
}) {
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        tone === "good"
          ? "border-mid-green/25 bg-light-green/15"
          : tone === "warn"
            ? "border-amber-200 bg-amber-50"
            : "border-dark-primary/8 bg-white"
      }`}
    >
      <p className="text-xl font-semibold tabular-nums text-dark-primary">{value}</p>
      <p className="text-[11px] text-mid-green">{label}</p>
    </div>
  );
}

function TableSkeletonRows() {
  return (
    <>
      {Array.from({ length: 8 }).map((_, i) => (
        <tr key={i}>
          <td colSpan={9} className="px-3 py-2">
            <div className="h-9 animate-pulse rounded-md bg-dark-secondary/10" />
          </td>
        </tr>
      ))}
    </>
  );
}
