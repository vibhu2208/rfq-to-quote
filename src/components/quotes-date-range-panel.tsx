"use client";

import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfDay,
  subDays,
  subMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

type QuickId =
  | "this-week"
  | "next-week"
  | "last-week"
  | "today"
  | "last-available"
  | "last-7"
  | "last-15"
  | "last-30"
  | "this-month"
  | "custom";

const QUICK_ITEMS: { id: QuickId; label: string }[] = [
  { id: "this-week", label: "This week" },
  { id: "next-week", label: "Next week" },
  { id: "last-week", label: "Last week" },
  { id: "today", label: "Today" },
  { id: "last-available", label: "Last available day" },
  { id: "last-7", label: "Last 7 days" },
  { id: "last-15", label: "Last 15 days" },
  { id: "last-30", label: "Last 30 days" },
  { id: "this-month", label: "This month" },
  { id: "custom", label: "Custom" },
];

function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = parseISO(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : startOfDay(parsed);
}

function iso(day: Date) {
  return format(day, "yyyy-MM-dd");
}

function displayDay(value: string) {
  const day = parseDay(value);
  return day ? format(day, "MMM d, yyyy") : "Select date";
}

function weekRange(anchor: Date, offsetWeeks: number) {
  const start = startOfWeek(anchor, { weekStartsOn: 0 });
  const shifted = subDays(start, -offsetWeeks * 7);
  return { from: shifted, to: subDays(shifted, -6) };
}

function rangeForQuick(id: QuickId, today: Date): { from: Date; to: Date } | null {
  if (id === "custom") return null;
  if (id === "today" || id === "last-available") return { from: today, to: today };
  if (id === "this-week") return weekRange(today, 0);
  if (id === "next-week") return weekRange(today, 1);
  if (id === "last-week") return weekRange(today, -1);
  if (id === "last-7") return { from: subDays(today, 6), to: today };
  if (id === "last-15") return { from: subDays(today, 14), to: today };
  if (id === "last-30") return { from: subDays(today, 29), to: today };
  return { from: startOfMonth(today), to: today };
}

function ordered(a: Date | null, b: Date | null) {
  if (a && b && isAfter(a, b)) return { start: b, end: a };
  return { start: a, end: b };
}

const HOURS_12 = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0")
);
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
const PERIODS = ["AM", "PM"];
const WHEEL_ITEM = 36;

function splitTime(value: string) {
  const [rawHour = "00", rawMinute = "00"] = value.split(":");
  const hour24 = Number(rawHour);
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return {
    hour: String(hour12).padStart(2, "0"),
    minute: rawMinute.padStart(2, "0"),
    period,
  };
}

function joinTime(hour: string, minute: string, period: string) {
  let hour24 = Number(hour) % 12;
  if (period === "PM") hour24 += 12;
  return `${String(hour24).padStart(2, "0")}:${minute}`;
}

function normalizeTypedValue(raw: string, values: string[], current: string) {
  const trimmed = raw.trim();
  if (!trimmed) return current;
  if (values.length <= 2) {
    const upper = trimmed.toUpperCase();
    if (upper.startsWith("P")) return "PM";
    if (upper.startsWith("A")) return "AM";
    return current;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return current;
  const padded = String(Number(digits)).padStart(2, "0");
  return values.includes(padded) ? padded : current;
}

function TimeWheelColumn({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: string[];
  value: string;
  onChange: (next: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ignoreScroll = useRef(false);
  const fromScroll = useRef(false);
  const [draft, setDraft] = useState(value);
  const draftRef = useRef(draft);
  const valueRef = useRef(value);
  const valuesRef = useRef(values);
  const onChangeRef = useRef(onChange);
  draftRef.current = draft;
  valueRef.current = value;
  valuesRef.current = values;
  onChangeRef.current = onChange;

  useLayoutEffect(() => {
    setDraft(value);
  }, [value]);

  function commitDraft(raw = draftRef.current) {
    const next = normalizeTypedValue(raw, valuesRef.current, valueRef.current);
    setDraft(next);
    if (next !== valueRef.current) onChangeRef.current(next);
  }

  useLayoutEffect(() => {
    function commitIfLeaving(event: Event) {
      const input = inputRef.current;
      if (!input) return;
      if (event.target instanceof Node && input.contains(event.target)) return;
      if (
        draftRef.current === valueRef.current &&
        input.value === valueRef.current
      ) {
        return;
      }
      commitDraft(input.value || draftRef.current);
    }
    document.addEventListener("pointerdown", commitIfLeaving, true);
    document.addEventListener("focusin", commitIfLeaving, true);
    return () => {
      document.removeEventListener("pointerdown", commitIfLeaving, true);
      document.removeEventListener("focusin", commitIfLeaving, true);
    };
  }, []);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (fromScroll.current) {
      fromScroll.current = false;
      return;
    }
    const index = Math.max(0, values.indexOf(value));
    const sync = () => {
      ignoreScroll.current = true;
      list.scrollTop = index * WHEEL_ITEM;
    };
    sync();
    const frame = window.requestAnimationFrame(() => {
      sync();
      ignoreScroll.current = false;
    });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            sync();
            window.requestAnimationFrame(() => {
              ignoreScroll.current = false;
            });
          });
    observer?.observe(list);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [value, values]);

  function step(delta: number) {
    const index = Math.max(0, values.indexOf(value));
    const next = values[(index + delta + values.length) % values.length];
    if (next) onChange(next);
  }

  function commitScroll() {
    const list = listRef.current;
    if (!list || ignoreScroll.current) return;
    const index = Math.round(list.scrollTop / WHEEL_ITEM);
    const next = values[Math.min(values.length - 1, Math.max(0, index))];
    if (next && next !== value) {
      fromScroll.current = true;
      onChange(next);
    }
  }

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          step(1);
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          step(-1);
        }
      }}
      onScroll={commitScroll}
      style={{ height: 108 }}
      className={`snap-y snap-mandatory overflow-y-auto overscroll-contain [mask-image:linear-gradient(to_bottom,transparent,black_22%,black_78%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
        values.length <= 2 ? "w-14" : "w-12"
      }`}
    >
      <div className="h-9" aria-hidden />
      {values.map((item) => {
        const selected = item === value;
        if (selected) {
          return (
            <div
              key={item}
              role="option"
              aria-label={`${label} ${item}`}
              aria-selected="true"
              className="flex h-9 w-full snap-center items-center justify-center"
            >
              <input
                ref={inputRef}
                aria-label={`${label} value`}
                value={draft}
                inputMode={values.length <= 2 ? "text" : "numeric"}
                autoComplete="off"
                maxLength={2}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => {
                  const raw = event.target.value;
                  setDraft(raw);
                  const digits = raw.replace(/\D/g, "");
                  const complete =
                    values.length <= 2
                      ? /^(a|am|p|pm)$/i.test(raw.trim())
                      : digits.length === 2;
                  if (!complete) return;
                  const next = normalizeTypedValue(raw, values, value);
                  if (next !== value) onChange(next);
                }}
                onBlur={(event) => commitDraft(event.currentTarget.value)}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitDraft(event.currentTarget.value);
                    event.currentTarget.blur();
                  }
                }}
                className="h-9 w-full bg-transparent text-center font-medium text-dark-primary outline-none tabular-nums"
                style={{ fontSize: 20, lineHeight: 1 }}
              />
            </div>
          );
        }
        return (
          <button
            key={item}
            type="button"
            role="option"
            aria-label={`${label} ${item}`}
            aria-selected={false}
            onClick={() => onChange(item)}
            className="flex h-9 w-full snap-center items-center justify-center tabular-nums"
          >
            <span
              className="font-normal text-[#c4c4c4]"
              style={{ fontSize: 16, lineHeight: 1 }}
            >
              {item}
            </span>
          </button>
        );
      })}
      <div className="h-9" aria-hidden />
    </div>
  );
}

function TimeWheel({
  label,
  value,
  onChange,
}: {
  label: "Start" | "End";
  value: string;
  onChange: (next: string) => void;
}) {
  const parts = splitTime(value);
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1.5 text-[13px] text-mid-green">{label}</p>
      <div className="flex items-center justify-center rounded-[18px] border border-[#e6e6e6] bg-[#f7f7f7] px-3 py-1">
        <TimeWheelColumn
          label={`${label} hour`}
          values={HOURS_12}
          value={parts.hour}
          onChange={(hour) => onChange(joinTime(hour, parts.minute, parts.period))}
        />
        <span
          className="px-1 font-medium leading-none text-dark-primary"
          style={{ fontSize: 20 }}
        >
          :
        </span>
        <TimeWheelColumn
          label={`${label} minute`}
          values={MINUTES}
          value={parts.minute}
          onChange={(minute) => onChange(joinTime(parts.hour, minute, parts.period))}
        />
        <TimeWheelColumn
          label={`${label} period`}
          values={PERIODS}
          value={parts.period}
          onChange={(period) => onChange(joinTime(parts.hour, parts.minute, period))}
        />
      </div>
    </div>
  );
}

export function QuotesDateRangePanel({
  from,
  to,
  onApply,
  onCancel,
  panelRef,
  style,
}: {
  from: string;
  to: string;
  onApply: (from: string, to: string) => void;
  onCancel: () => void;
  panelRef?: Ref<HTMLDivElement>;
  style?: CSSProperties;
}) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const initialFrom = parseDay(from);
  const initialTo = parseDay(to);
  const seeded = rangeForQuick("last-7", today)!;
  const [draftFrom, setDraftFrom] = useState<Date | null>(
    initialFrom || (initialTo ? initialTo : seeded.from)
  );
  const [draftTo, setDraftTo] = useState<Date | null>(
    initialTo || (initialFrom ? initialFrom : seeded.to)
  );
  const [pickingEnd, setPickingEnd] = useState(false);
  const [quick, setQuick] = useState<QuickId>(from || to ? "custom" : "last-7");
  const [view, setView] = useState(() =>
    startOfMonth(initialFrom || initialTo || seeded.from)
  );
  const [setTime, setSetTime] = useState(false);
  const [fromTime, setFromTime] = useState("00:00");
  const [toTime, setToTime] = useState("23:59");

  const { start, end } = ordered(draftFrom, draftTo);
  const years = useMemo(() => {
    const current = today.getFullYear();
    return Array.from({ length: 8 }, (_, i) => current - 5 + i);
  }, [today]);
  const days = useMemo(() => {
    return eachDayOfInterval({
      start: startOfWeek(startOfMonth(view), { weekStartsOn: 0 }),
      end: endOfWeek(endOfMonth(view), { weekStartsOn: 0 }),
    });
  }, [view]);

  function applyQuick(id: QuickId) {
    setQuick(id);
    const range = rangeForQuick(id, today);
    if (!range) return;
    setDraftFrom(range.from);
    setDraftTo(range.to);
    setPickingEnd(false);
    setView(startOfMonth(range.from));
  }

  function pickDay(day: Date) {
    const next = startOfDay(day);
    setQuick("custom");
    if (!pickingEnd || !draftFrom) {
      setDraftFrom(next);
      setDraftTo(next);
      setPickingEnd(true);
      return;
    }
    setDraftTo(next);
    setPickingEnd(false);
  }

  function apply() {
    const nextStart = start || end;
    const nextEnd = end || start;
    if (!nextStart || !nextEnd) return;
    onApply(iso(nextStart), iso(nextEnd));
  }

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Date range"
      style={style}
      className="fixed z-[10000] mt-0 flex max-h-[calc(100vh-16px)] w-[min(40rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-dark-primary/10 bg-white shadow-[0_18px_44px_rgba(11,43,38,0.18)]"
    >
      <p className="px-4 pt-2.5 text-sm font-medium text-mid-green">Date Range</p>
      <div className="flex flex-wrap items-center gap-2 border-b border-dark-primary/8 px-3 py-2">
        <span className="rounded-lg bg-dark-secondary/[0.05] px-2.5 py-1 text-xs font-medium text-mid-green">
          Days
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <div
            aria-label="Range start"
            className="rounded-lg border border-dark-primary/10 bg-dark-secondary/[0.03] px-2.5 py-1 text-xs font-medium text-dark-primary"
          >
            {displayDay(start ? iso(start) : "")}{" "}
            <span className="tabular-nums text-mid-green">{fromTime}</span>
          </div>
          <span className="text-xs text-mid-green">to</span>
          <div
            aria-label="Range end"
            className="rounded-lg border border-dark-primary/10 bg-dark-secondary/[0.03] px-2.5 py-1 text-xs font-medium text-dark-primary"
          >
            {displayDay(end ? iso(end) : "")}{" "}
            <span className="tabular-nums text-mid-green">{toTime}</span>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:flex-row">
        <div className="flex shrink-0 flex-row gap-0.5 overflow-x-auto border-b border-dark-primary/8 p-1.5 sm:w-40 sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r">
          {QUICK_ITEMS.map((item) => {
            const active = quick === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => applyQuick(item.id)}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-left text-[12px] ${
                  active
                    ? "bg-mid-green/15 font-medium text-dark-primary"
                    : "text-dark-primary hover:bg-dark-secondary/[0.05]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="min-w-0 flex-1 p-2.5">
          <div className="mb-1 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setView((month) => subMonths(month, 1))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-mid-green hover:bg-dark-secondary/[0.06]"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Month"
                value={view.getMonth()}
                onChange={(e) =>
                  setView(new Date(view.getFullYear(), Number(e.target.value), 1))
                }
                className="h-8 rounded-lg border-0 bg-dark-secondary/[0.05] px-2 text-sm font-medium text-dark-primary outline-none"
              >
                {MONTHS.map((month, index) => (
                  <option key={month} value={index}>
                    {month}
                  </option>
                ))}
              </select>
              <select
                aria-label="Year"
                value={view.getFullYear()}
                onChange={(e) =>
                  setView(new Date(Number(e.target.value), view.getMonth(), 1))
                }
                className="h-8 rounded-lg border-0 bg-dark-secondary/[0.05] px-2 text-sm font-medium text-dark-primary outline-none"
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setView((month) => addMonths(month, 1))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-mid-green hover:bg-dark-secondary/[0.06]"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-semibold tracking-wide text-mid-green">
            {WEEKDAYS.map((day) => (
              <span key={day} className="py-1">
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const inMonth = isSameMonth(day, view);
              const isStart = start ? isSameDay(day, start) : false;
              const isEnd = end ? isSameDay(day, end) : false;
              const inRange =
                start &&
                end &&
                !isBefore(day, start) &&
                !isAfter(day, end);
              return (
                <div
                  key={iso(day)}
                  className={
                    inRange
                      ? isStart && isEnd
                        ? "rounded-full bg-mid-green/15"
                        : isStart
                          ? "rounded-l-full bg-mid-green/15"
                          : isEnd
                            ? "rounded-r-full bg-mid-green/15"
                            : "bg-mid-green/15"
                      : undefined
                  }
                >
                  <button
                    type="button"
                    aria-label={format(day, "MMMM d, yyyy")}
                    onClick={() => pickDay(day)}
                    className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[13px] ${
                      isStart || isEnd
                        ? "bg-dark-primary font-semibold text-background"
                        : inMonth
                          ? "text-dark-primary hover:bg-white"
                          : "text-mid-green/40 hover:bg-white/70"
                    }`}
                  >
                    {format(day, "d")}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {setTime ? (
        <div className="flex flex-col gap-2 border-t border-dark-primary/8 px-3 py-2 sm:flex-row">
          <TimeWheel label="Start" value={fromTime} onChange={setFromTime} />
          <TimeWheel label="End" value={toTime} onChange={setToTime} />
        </div>
      ) : null}

      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-dark-primary/8 px-3 py-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-mid-green">
          <input
            type="checkbox"
            aria-label="Set Time"
            checked={setTime}
            onChange={(e) => setSetTime(e.target.checked)}
            className="peer sr-only"
          />
          <span
            className={`relative h-5 w-9 rounded-full transition ${
              setTime ? "bg-dark-primary" : "bg-dark-secondary/20"
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
                setTime ? "left-4" : "left-0.5"
              }`}
            />
          </span>
          Set Time
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 rounded-full border border-dark-primary/15 px-3 text-xs font-medium text-dark-primary hover:bg-dark-secondary/[0.05]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={apply}
            className="h-8 rounded-full bg-dark-primary px-3.5 text-xs font-medium text-background"
          >
            Apply range
          </button>
        </div>
      </div>
    </div>
  );
}
