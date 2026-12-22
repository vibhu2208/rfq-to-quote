"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Phone, Plus, Search, SlidersHorizontal, Upload, X } from "lucide-react";
import { dialogBackdropDismissProps, useDismissOnEscape } from "@/lib/dialog-dismiss";

type UserRef = { id: string; name: string; email: string };
type TagOption = { tag: string; count: number };

export type TelemarketingToolbarFilters = {
  view: "active" | "archived";
  source: string;
  assignee: string;
  districtTag: string;
  boardTag: string;
  otherTag: string;
};

type FilterKey = keyof TelemarketingToolbarFilters;

const SOURCE_LABELS: Record<string, string> = {
  ALL: "All sources",
  IMPORTED: "Imported",
  MANUAL: "Manual",
};

const fieldClass =
  "h-9 w-full rounded-lg border border-dark-primary/10 bg-white px-3 text-[13px] text-dark-primary outline-none focus:border-mid-green/50 focus:ring-1 focus:ring-mid-green/20";

export function TelemarketingToolbar({
  qInput,
  onQInput,
  listFetching,
  filters,
  onFilterChange,
  onClearAll,
  users,
  districtTags,
  boardTags,
  otherTags,
  onImport,
  onNew,
}: {
  qInput: string;
  onQInput: (value: string) => void;
  listFetching: boolean;
  filters: TelemarketingToolbarFilters;
  onFilterChange: (key: FilterKey, value: string) => void;
  onClearAll: () => void;
  users: UserRef[];
  districtTags: TagOption[];
  boardTags: TagOption[];
  otherTags: TagOption[];
  onImport: () => void;
  onNew: () => void;
}) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);

  useOutsideDismiss(popoverOpen, popoverRef, () => setPopoverOpen(false));
  useOutsideDismiss(addMenuOpen, addMenuRef, () => setAddMenuOpen(false));

  const moreFilterCount = [
    filters.assignee,
    filters.districtTag,
    filters.boardTag,
    filters.otherTag,
  ].filter((v) => v !== "ALL").length;
  const mobileFilterCount =
    moreFilterCount + (filters.source !== "ALL" ? 1 : 0) + (filters.view === "archived" ? 1 : 0);

  const userLabel = (id: string) => {
    if (id === "UNASSIGNED") return "Unassigned";
    const u = users.find((x) => x.id === id);
    return u?.name || u?.email || "User";
  };

  const chips: { key: FilterKey; label: string }[] = [];
  if (filters.source !== "ALL") chips.push({ key: "source", label: `Source: ${SOURCE_LABELS[filters.source] ?? filters.source}` });
  if (filters.assignee !== "ALL") chips.push({ key: "assignee", label: `Assignee: ${userLabel(filters.assignee)}` });
  if (filters.districtTag !== "ALL") chips.push({ key: "districtTag", label: `District: ${filters.districtTag}` });
  if (filters.boardTag !== "ALL") chips.push({ key: "boardTag", label: `Board: ${filters.boardTag}` });
  if (filters.otherTag !== "ALL") chips.push({ key: "otherTag", label: `Tag: ${filters.otherTag}` });

  const filterFields = (
    <FilterFields
      filters={filters}
      onFilterChange={onFilterChange}
      users={users}
      districtTags={districtTags}
      boardTags={boardTags}
      otherTags={otherTags}
    />
  );

  return (
    <div className="shrink-0 space-y-2 text-[13px]">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-dark-secondary text-background">
          <Phone className="h-3.5 w-3.5" strokeWidth={2} />
        </div>
        <h1 className="truncate text-[17px] font-semibold tracking-tight text-dark-primary">
          Telemarketing
        </h1>
        {listFetching ? (
          <span className="text-[11px] text-mid-green" aria-live="polite">
            Updating…
          </span>
        ) : null}
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <button
            type="button"
            onClick={onImport}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dark-primary/12 bg-white px-3 text-[13px] font-medium text-dark-primary hover:bg-dark-secondary/[0.04]"
          >
            <Upload className="h-4 w-4 text-mid-green" /> Import
          </button>
          <button
            type="button"
            onClick={onNew}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-dark-secondary px-3.5 text-[13px] font-medium text-background hover:bg-dark-primary"
          >
            <Plus className="h-4 w-4" /> New contact
          </button>
        </div>
        <div className="relative ml-auto md:hidden" ref={addMenuRef}>
          <button
            type="button"
            aria-label="Add contacts"
            aria-expanded={addMenuOpen}
            onClick={() => setAddMenuOpen((o) => !o)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-dark-secondary text-background"
          >
            <Plus className="h-4 w-4" />
          </button>
          {addMenuOpen ? (
            <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-lg border border-dark-primary/10 bg-white py-1 shadow-[0_12px_32px_rgba(11,43,38,0.16)]">
              <MenuItem
                icon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setAddMenuOpen(false);
                  onNew();
                }}
              >
                New contact
              </MenuItem>
              <MenuItem
                icon={<Upload className="h-4 w-4" />}
                onClick={() => {
                  setAddMenuOpen(false);
                  onImport();
                }}
              >
                Import CSV
              </MenuItem>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-primary/35" />
          <input
            className="h-9 w-full rounded-lg border border-dark-primary/10 bg-white py-1.5 pl-9 pr-8 text-[13px] text-dark-primary outline-none placeholder:text-dark-primary/40 focus:border-mid-green/40"
            placeholder="Search name, company, phone, email…"
            value={qInput}
            onChange={(e) => onQInput(e.target.value)}
            aria-label="Search telemarketing contacts"
            aria-busy={listFetching}
          />
          {qInput ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onQInput("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-dark-primary/40 hover:text-dark-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <ViewToggle value={filters.view} onChange={(v) => onFilterChange("view", v)} />
          <div className="relative">
            <select
              className="h-9 appearance-none rounded-lg border border-dark-primary/10 bg-white py-1.5 pl-3 pr-8 text-[13px] text-dark-primary outline-none focus:border-mid-green/40"
              value={filters.source}
              aria-label="Contact source"
              onChange={(e) => onFilterChange("source", e.target.value)}
            >
              <option value="ALL">All sources</option>
              <option value="IMPORTED">Imported</option>
              <option value="MANUAL">Manual</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dark-primary/45" />
          </div>
          <div className="relative" ref={popoverRef}>
            <FiltersButton
              count={moreFilterCount}
              expanded={popoverOpen}
              onClick={() => setPopoverOpen((o) => !o)}
            />
            {popoverOpen ? (
              <div className="absolute right-0 z-30 mt-1.5 w-72 rounded-lg border border-dark-primary/10 bg-white p-3 shadow-[0_12px_32px_rgba(11,43,38,0.16)]">
                {filterFields}
              </div>
            ) : null}
          </div>
        </div>

        <div className="md:hidden">
          <FiltersButton
            count={mobileFilterCount}
            expanded={sheetOpen}
            onClick={() => setSheetOpen(true)}
          />
        </div>
      </div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-mid-green/20 bg-light-green/20 py-0.5 pl-2.5 pr-1 text-[11px] font-medium text-dark-secondary"
            >
              {chip.label}
              <button
                type="button"
                aria-label={`Remove filter ${chip.label}`}
                onClick={() => onFilterChange(chip.key, "ALL")}
                className="rounded-full p-0.5 hover:bg-dark-secondary/10"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={onClearAll}
            className="px-1 font-medium text-mid-green hover:text-dark-primary hover:underline"
          >
            <span className="text-[11px]">Clear all</span>
          </button>
        </div>
      ) : null}

      {sheetOpen ? (
        <FilterSheet onClose={() => setSheetOpen(false)}>
          <div className="space-y-3">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-mid-green">View</span>
              <ViewToggle
                value={filters.view}
                onChange={(v) => onFilterChange("view", v)}
                fullWidth
              />
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-mid-green">Source</span>
              <select
                className={fieldClass}
                value={filters.source}
                onChange={(e) => onFilterChange("source", e.target.value)}
              >
                <option value="ALL">All sources</option>
                <option value="IMPORTED">Imported</option>
                <option value="MANUAL">Manual</option>
              </select>
            </label>
            {filterFields}
          </div>
        </FilterSheet>
      ) : null}
    </div>
  );
}

function FilterFields({
  filters,
  onFilterChange,
  users,
  districtTags,
  boardTags,
  otherTags,
}: {
  filters: TelemarketingToolbarFilters;
  onFilterChange: (key: FilterKey, value: string) => void;
  users: UserRef[];
  districtTags: TagOption[];
  boardTags: TagOption[];
  otherTags: TagOption[];
}) {
  const anyActive =
    filters.assignee !== "ALL" ||
    filters.districtTag !== "ALL" ||
    filters.boardTag !== "ALL" ||
    filters.otherTag !== "ALL";
  return (
    <div className="space-y-2.5">
      <label htmlFor="tm-filter-assignee" className="block space-y-1">
        <span className="text-[11px] font-medium text-mid-green">Assignee</span>
        <select
          id="tm-filter-assignee"
          className={fieldClass}
          value={filters.assignee}
          aria-label="Filter by assignee"
          onChange={(e) => onFilterChange("assignee", e.target.value)}
        >
          <option value="ALL">All</option>
          <option value="UNASSIGNED">Unassigned</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name || u.email}
            </option>
          ))}
        </select>
      </label>
      <TagSelect
        id="tm-filter-district"
        label="District"
        value={filters.districtTag}
        options={districtTags}
        onChange={(v) => onFilterChange("districtTag", v)}
      />
      <TagSelect
        id="tm-filter-board"
        label="Board"
        value={filters.boardTag}
        options={boardTags}
        onChange={(v) => onFilterChange("boardTag", v)}
      />
      {otherTags.length > 0 ? (
        <TagSelect
          id="tm-filter-other-tag"
          label="Tag / Area"
          value={filters.otherTag}
          options={otherTags}
          onChange={(v) => onFilterChange("otherTag", v)}
        />
      ) : null}
      {anyActive ? (
        <button
          type="button"
          className="font-medium text-mid-green hover:underline"
          onClick={() => {
            onFilterChange("assignee", "ALL");
            onFilterChange("districtTag", "ALL");
            onFilterChange("boardTag", "ALL");
            onFilterChange("otherTag", "ALL");
          }}
        >
          <span className="text-[12px]">Reset these filters</span>
        </button>
      ) : null}
    </div>
  );
}

function TagSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: TagOption[];
  onChange: (value: string) => void;
}) {
  return (
    <label htmlFor={id} className="block space-y-1">
      <span className="text-[11px] font-medium text-mid-green">{label}</span>
      <select
        id={id}
        className={fieldClass}
        aria-label={`Filter by ${label.toLowerCase()}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="ALL">All</option>
        {options.map((t) => (
          <option key={t.tag} value={t.tag}>
            {t.tag} ({t.count})
          </option>
        ))}
      </select>
    </label>
  );
}

function ViewToggle({
  value,
  onChange,
  fullWidth,
}: {
  value: "active" | "archived";
  onChange: (value: "active" | "archived") => void;
  fullWidth?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Contact view"
      className={`inline-flex h-9 rounded-lg border border-dark-primary/10 bg-white p-0.5 ${fullWidth ? "w-full" : ""}`}
    >
      {(["active", "archived"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`rounded-md px-3 text-[13px] font-medium capitalize transition ${fullWidth ? "flex-1" : ""} ${
            value === v
              ? "bg-dark-secondary text-background"
              : "text-mid-green hover:text-dark-primary"
          }`}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

function FiltersButton({
  count,
  expanded,
  onClick,
}: {
  count: number;
  expanded: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border bg-white px-3 text-[13px] text-dark-primary ${
        count > 0 ? "border-mid-green/40 ring-1 ring-mid-green/15" : "border-dark-primary/10"
      }`}
    >
      <SlidersHorizontal className="h-3.5 w-3.5 text-mid-green" />
      Filters
      {count > 0 ? (
        <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-dark-secondary px-1 text-[10px] font-semibold text-background">
          {count}
        </span>
      ) : null}
    </button>
  );
}

function MenuItem({
  icon,
  children,
  onClick,
}: {
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-dark-primary hover:bg-dark-secondary/[0.06]"
    >
      <span className="text-mid-green">{icon}</span>
      {children}
    </button>
  );
}

function FilterSheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  useDismissOnEscape(true, onClose);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-dark-primary/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tm-filter-sheet-title"
      {...dialogBackdropDismissProps(onClose)}
    >
      <div
        className="max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-dark-primary/15" aria-hidden />
        <div className="mb-3 flex items-center justify-between">
          <h2 id="tm-filter-sheet-title" className="text-base font-semibold text-dark-primary">
            Filters
          </h2>
          <button type="button" onClick={onClose} aria-label="Close filters">
            <X className="h-5 w-5 text-mid-green" />
          </button>
        </div>
        {children}
        <button
          type="button"
          onClick={onClose}
          className="mt-4 h-10 w-full rounded-lg bg-dark-secondary font-medium text-background"
        >
          <span className="text-sm">Show results</span>
        </button>
      </div>
    </div>
  );
}

function useOutsideDismiss(
  open: boolean,
  ref: React.RefObject<HTMLElement | null>,
  onDismiss: () => void
) {
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });
  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) dismissRef.current();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") dismissRef.current();
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, ref]);
}
