"use client";

import type { TelemarketingCallStatus } from "@prisma/client";
import { STATUS_DOT_CLASS } from "@/components/telemarketing/status-chip";
import {
  TELEMARKETING_CALL_STATUSES,
  TELEMARKETING_CALL_STATUS_LABELS,
  TELEMARKETING_CALL_STATUS_SHORT_LABELS,
} from "@/lib/telemarketing/constants";

type Props = {
  activeStatus: string;
  statusCounts: Record<string, number>;
  onSelect: (status: string) => void;
  countsPending?: boolean;
};

type Step = {
  key: string;
  label: string;
  shortLabel: string;
  status: TelemarketingCallStatus | null;
  count: number | null;
  selected: boolean;
  next: string;
};

export function CallStatusProcessBar({
  activeStatus,
  statusCounts,
  onSelect,
  countsPending = false,
}: Props) {
  const allSelected = !activeStatus || activeStatus === "ALL";
  const steps: Step[] = [
    {
      key: "ALL",
      label: "All",
      shortLabel: "All",
      status: null,
      count: countsPending ? null : statusCounts.ALL ?? 0,
      selected: allSelected,
      next: "ALL",
    },
    ...TELEMARKETING_CALL_STATUSES.map((status) => {
      const selected = activeStatus === status;
      return {
        key: status,
        label: TELEMARKETING_CALL_STATUS_LABELS[status],
        shortLabel: TELEMARKETING_CALL_STATUS_SHORT_LABELS[status],
        status,
        count: countsPending ? null : statusCounts[status] || 0,
        selected,
        next: selected ? "ALL" : status,
      };
    }),
  ];

  return (
    <>
      <div
        className="hidden w-full min-w-max items-stretch text-xs md:flex xl:text-[13px]"
        role="tablist"
        aria-label="Call status process"
      >
        {steps.map((step, index) => (
          <ChevronStep
            key={step.key}
            step={step}
            first={index === 0}
            last={index === steps.length - 1}
            onClick={() => onSelect(step.next)}
          />
        ))}
      </div>
      <div
        className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto px-1 py-0.5 text-xs md:hidden"
        role="tablist"
        aria-label="Call status filter"
      >
        {steps.map((step) => (
          <button
            key={step.key}
            type="button"
            role="tab"
            aria-selected={step.selected}
            title={step.label}
            onClick={() => onSelect(step.next)}
            className={`inline-flex shrink-0 snap-start items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium ${
              step.selected
                ? "border-dark-secondary bg-dark-secondary text-background"
                : "border-dark-primary/10 bg-white text-dark-primary"
            }`}
          >
            {step.status ? (
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT_CLASS[step.status]}`} aria-hidden />
            ) : null}
            {step.shortLabel}
            <CountBadge count={step.count} selected={step.selected} />
          </button>
        ))}
      </div>
    </>
  );
}

function ChevronStep({
  step,
  first,
  last,
  onClick,
}: {
  step: Step;
  first: boolean;
  last: boolean;
  onClick: () => void;
}) {
  const clip = first
    ? "polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%)"
    : last
      ? "polygon(0 0, 100% 0, 100% 100%, 0 100%, 12px 50%)"
      : "polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 12px 50%)";

  return (
    <button
      type="button"
      role="tab"
      aria-selected={step.selected}
      title={step.label}
      onClick={onClick}
      style={{ clipPath: clip }}
      className={`relative -ml-px flex min-h-[2.5rem] flex-1 shrink-0 items-center justify-center gap-1.5 py-2 font-medium transition first:ml-0 ${
        first ? "pl-3 pr-5" : last ? "pl-5 pr-3" : "px-5"
      } ${
        step.selected
          ? "z-[1] bg-dark-secondary text-background"
          : "bg-white text-dark-primary ring-1 ring-inset ring-dark-primary/10 hover:bg-dark-secondary/[0.04]"
      } ${first ? "rounded-l-md" : ""} ${last ? "rounded-r-md" : ""}`}
    >
      {step.status ? (
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_CLASS[step.status]} ${
            step.selected ? "ring-2 ring-background/30" : ""
          }`}
          aria-hidden
        />
      ) : null}
      <span className="whitespace-nowrap">
        <span className="xl:hidden">{step.shortLabel}</span>
        <span className="hidden xl:inline">{step.label}</span>
      </span>
      <CountBadge count={step.count} selected={step.selected} />
    </button>
  );
}

function CountBadge({ count, selected }: { count: number | null; selected: boolean }) {
  return (
    <span
      className={`inline-flex min-w-[1.375rem] items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
        selected ? "bg-white/20 text-background" : "bg-background text-dark-primary"
      }`}
    >
      {count == null ? "–" : count}
    </span>
  );
}
