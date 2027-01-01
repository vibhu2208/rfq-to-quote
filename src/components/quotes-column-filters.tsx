"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { Calendar, ChevronLeft, ChevronRight, Filter } from "lucide-react";
import {
  QUOTE_LIST_COLUMN_STATUSES,
  QUOTE_LIST_SOURCES,
  quoteListStatusFilterIncludes,
} from "@/lib/quote-list";
import { QUOTE_SOURCE_LABELS } from "@/lib/quote-source";

const PANEL_WIDTH = 248;
const DATETIME_PANEL_WIDTH = 332;
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
const FILTER_OPEN_EVENT = "quotes-column-filter-open";

function announceFilterOpen(id: string) {
  window.dispatchEvent(new CustomEvent(FILTER_OPEN_EVENT, { detail: id }));
}

function useCloseWhenOtherFilterOpens(id: string, onClose: () => void) {
  useEffect(() => {
    const onOpen = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) onClose();
    };
    window.addEventListener(FILTER_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(FILTER_OPEN_EVENT, onOpen);
  }, [id, onClose]);
}

function optionClass(active: boolean) {
  return `block w-full rounded-md px-2 py-1.5 text-left text-xs ${
    active
      ? "bg-mid-green/15 font-medium text-dark-primary"
      : "text-dark-primary hover:bg-dark-secondary/[0.06]"
  }`;
}

function panelPosition(
  button: HTMLButtonElement,
  width: number,
  heightEstimate: number
) {
  const box = button.getBoundingClientRect();
  const left = Math.max(8, Math.min(box.left, window.innerWidth - width - 8));
  const below = box.bottom + 6;
  const maxTop = Math.max(8, window.innerHeight - heightEstimate - 8);
  return { top: Math.min(below, maxTop), left };
}

function FilterTrigger({
  label,
  active,
  open,
  icon,
  onClick,
}: {
  label: string;
  active: boolean;
  open: boolean;
  icon: "filter" | "calendar";
  onClick: (button: HTMLButtonElement) => void;
}) {
  const Icon = icon === "calendar" ? Calendar : Filter;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick(e.currentTarget);
      }}
      className={`relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition ${
        active
          ? "bg-dark-primary text-background shadow-sm"
          : open
            ? "bg-mid-green/20 text-dark-primary"
            : "text-mid-green/80 hover:bg-dark-secondary/10 hover:text-dark-primary"
      }`}
      aria-label={`Filter ${label}${active ? " (active)" : ""}`}
      aria-expanded={open}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
    </button>
  );
}

function FilterPanel({
  title,
  top,
  left,
  width = PANEL_WIDTH,
  scrollable = true,
  layoutKey,
  onClear,
  onClose,
  children,
}: {
  title: string;
  top: number;
  left: number;
  width?: number;
  scrollable?: boolean;
  layoutKey?: string;
  onClear: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const ignoreLabel = `Filter ${title}`;

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (panelRef.current?.contains(event.target as Node)) return;
      if (target?.closest(`[aria-label^='${ignoreLabel}']`)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ignoreLabel, onClose]);

  useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let nextTop = top;
    let nextLeft = left;
    if (rect.bottom > window.innerHeight - 8) {
      nextTop = Math.max(8, window.innerHeight - rect.height - 8);
    }
    if (rect.right > window.innerWidth - 8) {
      nextLeft = Math.max(8, window.innerWidth - rect.width - 8);
    }
    if (nextTop !== top) el.style.top = `${nextTop}px`;
    if (nextLeft !== left) el.style.left = `${nextLeft}px`;
  }, [top, left, width, layoutKey]);

  return createPortal(
    <div
      ref={panelRef}
      data-quote-column-filter=""
      className={`fixed z-[10000] rounded-xl border border-dark-primary/10 bg-white p-2 shadow-[0_16px_40px_rgba(11,43,38,0.2)] ${
        scrollable
          ? "max-h-[min(32rem,calc(100vh-16px))] overflow-x-hidden overflow-y-auto"
          : "overflow-visible"
      }`}
      style={{ top, left, width }}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-mid-green">
          {title}
        </p>
        <button
          type="button"
          onClick={onClear}
          className="shrink-0 text-[11px] text-mid-green hover:underline"
        >
          Clear
        </button>
      </div>
      {children}
    </div>,
    document.body
  );
}

export function QuotesStatusColumnFilter({
  value,
  assist,
  onChange,
}: {
  value: string;
  assist: string;
  onChange: (next: { status: string; assist: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const assistOn = assist === "1";
  const selected = Boolean(value) || assistOn;
  const close = () => setOpen(false);
  useCloseWhenOtherFilterOpens("status", close);

  function toggle(button: HTMLButtonElement) {
    triggerRef.current = button;
    setRect(panelPosition(button, PANEL_WIDTH, 220));
    setOpen((v) => !v);
    if (!open) announceFilterOpen("status");
  }

  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      if (!triggerRef.current) return;
      setRect(panelPosition(triggerRef.current, PANEL_WIDTH, 220));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  return (
    <>
      <FilterTrigger
        label="Status"
        active={selected}
        open={open}
        icon="filter"
        onClick={toggle}
      />
      {open && rect ? (
        <FilterPanel
          title="Status"
          top={rect.top}
          left={rect.left}
          onClear={() => {
            onChange({ status: "", assist: "" });
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        >
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onChange({ status: "", assist: "" });
                setOpen(false);
              }}
              className={optionClass(!selected)}
            >
              All statuses
            </button>
            {QUOTE_LIST_COLUMN_STATUSES.map((status) => (
              <button
                key={status.value}
                type="button"
                onClick={() => {
                  onChange({ status: status.value, assist: "" });
                  setOpen(false);
                }}
                className={optionClass(
                  !assistOn && quoteListStatusFilterIncludes(value, status.value)
                )}
              >
                {status.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onChange({ status: "", assist: "1" });
                setOpen(false);
              }}
              className={optionClass(assistOn)}
            >
              Assist
            </button>
          </div>
        </FilterPanel>
      ) : null}
    </>
  );
}

function splitDateTime(value: string) {
  const [date = "", time = ""] = value.split("T");
  return { date, time: time.slice(0, 5) };
}

function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year!, month! - 1, day!);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function MiniMonthCalendar({
  selectedDate,
  onPick,
}: {
  selectedDate: string;
  onPick: (date: string) => void;
}) {
  const selected = parseIsoDate(selectedDate);
  const [viewMonth, setViewMonth] = useState(() =>
    startOfMonth(selected || new Date())
  );
  useEffect(() => {
    if (selected) setViewMonth(startOfMonth(selected));
  }, [selectedDate]);
  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(viewMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [viewMonth]);
  const today = new Date();

  return (
    <div className="rounded-xl bg-dark-secondary/[0.04] p-1.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-dark-primary">
          {format(viewMonth, "MMMM yyyy")}
        </p>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setViewMonth((month) => addMonths(month, -1))}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-mid-green hover:bg-white"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMonth((month) => addMonths(month, 1))}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-mid-green hover:bg-white"
            aria-label="Next month"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div className="mb-0.5 grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-mid-green">
        {WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {days.map((day) => {
          const iso = format(day, "yyyy-MM-dd");
          const inMonth = isSameMonth(day, viewMonth);
          const active = selected ? isSameDay(day, selected) : false;
          const isToday = isSameDay(day, today);
          return (
            <button
              key={iso}
              type="button"
              onClick={() => onPick(iso)}
              className={`h-6 rounded-md text-[11px] ${
                active
                  ? "bg-dark-primary font-semibold text-background"
                  : inMonth
                    ? "text-dark-primary hover:bg-white"
                    : "text-mid-green/45 hover:bg-white/70"
              } ${isToday && !active ? "ring-1 ring-mid-green/40" : ""}`}
            >
              {format(day, "d")}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TimeChip({
  label,
  value,
  open,
  onToggle,
}: {
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-haspopup="listbox"
      onClick={onToggle}
      className={`inline-flex h-8 min-w-[2.75rem] items-center justify-center rounded-lg px-2.5 text-sm font-semibold tabular-nums shadow-sm transition ${
        open
          ? "bg-dark-primary text-background"
          : "bg-white text-dark-primary ring-1 ring-dark-primary/10 hover:bg-mid-green/10"
      }`}
    >
      {value}
    </button>
  );
}

function TimeOptions({
  label,
  values,
  value,
  columns,
  onPick,
}: {
  label: string;
  values: string[];
  value: string;
  columns: string;
  onPick: (value: string) => void;
}) {
  return (
    <div
      role="listbox"
      aria-label={label}
      className={`absolute bottom-[calc(100%+6px)] left-0 right-0 z-20 grid ${columns} gap-1 rounded-xl border border-dark-primary/10 bg-white p-1.5 shadow-[0_12px_28px_rgba(11,43,38,0.16)]`}
    >
      {values.map((item) => {
        const active = item === value;
        return (
          <button
            key={item}
            type="button"
            role="option"
            aria-selected={active}
            onClick={() => onPick(item)}
            className={`flex h-7 items-center justify-center rounded-md text-xs tabular-nums transition ${
              active
                ? "bg-dark-primary font-semibold text-background"
                : "text-dark-primary hover:bg-mid-green/10"
            }`}
          >
            {item}
          </button>
        );
      })}
    </div>
  );
}

export function QuotesDateTimeColumnFilter({
  column,
  value,
  onChange,
}: {
  column: "Created" | "Updated";
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const initial = splitDateTime(value);
  const [draftDate, setDraftDate] = useState(initial.date);
  const [draftTime, setDraftTime] = useState(initial.time || "00:00");
  const [openSegment, setOpenSegment] = useState<"hour" | "minute" | null>(null);
  const [hour = "00", minute = "00"] = draftTime.split(":");
  const close = () => {
    setOpen(false);
    setOpenSegment(null);
  };
  useCloseWhenOtherFilterOpens(column.toLowerCase(), close);

  function toggle(button: HTMLButtonElement) {
    triggerRef.current = button;
    setRect(panelPosition(button, DATETIME_PANEL_WIDTH, 460));
    const next = splitDateTime(value);
    setDraftDate(next.date);
    setDraftTime(next.time || "00:00");
    setOpenSegment(null);
    setOpen((v) => !v);
    if (!open) announceFilterOpen(column.toLowerCase());
  }

  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      if (!triggerRef.current) return;
      setRect(panelPosition(triggerRef.current, DATETIME_PANEL_WIDTH, 460));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  const selected = parseIsoDate(draftDate);

  return (
    <>
      <FilterTrigger
        label={column}
        active={Boolean(value)}
        open={open}
        icon="calendar"
        onClick={toggle}
      />
      {open && rect ? (
        <FilterPanel
          title={column}
          top={rect.top}
          left={rect.left}
          width={DATETIME_PANEL_WIDTH}
          scrollable={false}
          layoutKey={openSegment || "closed"}
          onClear={() => {
            onChange("");
            setOpen(false);
            setOpenSegment(null);
          }}
          onClose={() => {
            setOpen(false);
            setOpenSegment(null);
          }}
        >
          <MiniMonthCalendar selectedDate={draftDate} onPick={setDraftDate} />
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <p className="text-[11px] text-mid-green">
              {selected ? format(selected, "dd MMM yyyy") : "Pick a date"}
            </p>
            <button
              type="button"
              onClick={() => setDraftDate(format(new Date(), "yyyy-MM-dd"))}
              className="rounded-full px-2 py-0.5 text-[11px] font-medium text-mid-green hover:bg-dark-secondary/[0.06]"
            >
              Today
            </button>
          </div>
          <input
            type="date"
            value={draftDate}
            onChange={(e) => setDraftDate(e.target.value)}
            aria-label={`${column} date`}
            className="sr-only"
          />
          <div
            role="group"
            aria-label={`${column} time picker`}
            className="relative mt-1.5 overflow-visible rounded-xl bg-dark-secondary/[0.04] px-3 py-1.5"
          >
            <div
              data-quote-time-row=""
              className="flex items-center justify-between gap-3"
            >
              <span className="text-[11px] font-medium tracking-wide text-mid-green">
                Time
              </span>
              <div className="flex items-center gap-1.5">
                <TimeChip
                  label={`${column} hour`}
                  value={hour || "00"}
                  open={openSegment === "hour"}
                  onToggle={() =>
                    setOpenSegment((current) =>
                      current === "hour" ? null : "hour"
                    )
                  }
                />
                <span className="text-base font-semibold text-mid-green">:</span>
                <TimeChip
                  label={`${column} minute`}
                  value={(minute || "00").padStart(2, "0")}
                  open={openSegment === "minute"}
                  onToggle={() =>
                    setOpenSegment((current) =>
                      current === "minute" ? null : "minute"
                    )
                  }
                />
              </div>
            </div>
            {openSegment === "hour" ? (
              <TimeOptions
                label={`${column} hour`}
                values={HOURS}
                value={hour || "00"}
                columns="grid-cols-6"
                onPick={(nextHour) => {
                  setDraftTime(
                    `${nextHour}:${(minute || "00").padStart(2, "0")}`
                  );
                  setOpenSegment(null);
                }}
              />
            ) : null}
            {openSegment === "minute" ? (
              <TimeOptions
                label={`${column} minute`}
                values={MINUTES}
                value={(minute || "00").padStart(2, "0")}
                columns="grid-cols-10"
                onPick={(nextMinute) => {
                  setDraftTime(`${hour || "00"}:${nextMinute}`);
                  setOpenSegment(null);
                }}
              />
            ) : null}
            <input
              type="time"
              value={draftTime}
              onChange={(e) => setDraftTime(e.target.value.slice(0, 5) || "00:00")}
              aria-label={`${column} time`}
              className="sr-only"
            />
          </div>
          <p className="mt-1.5 px-0.5 text-[11px] text-mid-green">
            {draftDate
              ? `From ${format(parseIsoDate(draftDate) || new Date(), "dd MMM yyyy")}, ${draftTime || "00:00"} IST`
              : "Shows quotes from this time onward"}
          </p>
          <button
            type="button"
            onClick={() => {
              onChange(draftDate ? `${draftDate}T${draftTime || "00:00"}` : "");
              setOpen(false);
            }}
            className="mt-1.5 h-8 w-full rounded-full bg-dark-primary text-xs font-medium text-background"
          >
            Apply {column} filter
          </button>
        </FilterPanel>
      ) : null}
    </>
  );
}

export function QuotesSourceColumnFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (source: string) => void;
}) {
  const selected = new Set(
    value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [draft, setDraft] = useState<Set<string>>(selected);
  const close = () => setOpen(false);
  useCloseWhenOtherFilterOpens("source", close);

  function toggle(button: HTMLButtonElement) {
    triggerRef.current = button;
    setRect(panelPosition(button, PANEL_WIDTH, 280));
    setDraft(
      new Set(
        value
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    setOpen((v) => !v);
    if (!open) announceFilterOpen("source");
  }

  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      if (!triggerRef.current) return;
      setRect(panelPosition(triggerRef.current, PANEL_WIDTH, 280));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  function toggleSource(source: string) {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(source)) next.delete(source);
      else next.add(source);
      return next;
    });
  }

  return (
    <>
      <FilterTrigger
        label="Source"
        active={Boolean(value)}
        open={open}
        icon="filter"
        onClick={toggle}
      />
      {open && rect ? (
        <FilterPanel
          title="Source"
          top={rect.top}
          left={rect.left}
          onClear={() => {
            onChange("");
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        >
          <div className="max-h-56 space-y-0.5 overflow-y-auto">
            {QUOTE_LIST_SOURCES.map((source) => (
              <label
                key={source}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-dark-primary hover:bg-dark-secondary/[0.06]"
              >
                <input
                  type="checkbox"
                  checked={draft.has(source)}
                  onChange={() => toggleSource(source)}
                  aria-label={QUOTE_SOURCE_LABELS[source]}
                  className="rounded border-light-green/50"
                />
                {QUOTE_SOURCE_LABELS[source]}
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(
                QUOTE_LIST_SOURCES.filter((source) => draft.has(source)).join(",")
              );
              setOpen(false);
            }}
            className="mt-2 h-8 w-full rounded-full bg-dark-primary text-xs font-medium text-background"
          >
            Apply Source filter
          </button>
        </FilterPanel>
      ) : null}
    </>
  );
}
