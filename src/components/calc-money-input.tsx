"use client";

import { useState, type KeyboardEvent } from "react";
import { round2 } from "@/lib/accounting/money";
import {
  evaluateMoneyFieldExpression,
  formatCalcNumber,
  looksLikeMoneyExpression,
} from "@/lib/quote-calculator";
import {
  formatMoneyCommitRangeError,
  moneyInlineErrorAfterRejectedCommit,
  resolveMoneyCommit,
} from "@/lib/calc-money-commit";
import { sanitizeMoneyDraft } from "@/lib/percent-input";

type Props = {
  value: number;
  onCommit: (value: number) => void;
  /** Marks the parent editor dirty while the field is being edited. */
  onDraftChange?: () => void;
  /** `data-line-field` id for autosave/dirty detection in the quote line table. */
  dataLineField?: string;
  /** Called when the typed value is below `min` or exceeds `max`. */
  onRangeError?: (message: string) => void;
  className?: string;
  title?: string;
  min?: number;
  max?: number;
  "aria-label"?: string;
  zeroPriceWarning?: string;
};

function displayValue(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return formatCalcNumber(round2(Math.max(0, value)));
}

/** Allow a single leading minus for simple (non-expression) amount drafts. */
function sanitizeSignedMoneyDraft(raw: string): string {
  const trimmed = raw.trimStart();
  const negative = trimmed.startsWith("-");
  const body = negative ? trimmed.slice(1) : trimmed;
  const cleaned = sanitizeMoneyDraft(body);
  if (cleaned === "" && negative) return "-";
  if (cleaned === "") return negative ? "-" : "";
  return negative ? `-${cleaned}` : cleaned;
}

export function CalcMoneyInput({
  value,
  onCommit,
  onDraftChange,
  dataLineField,
  onRangeError,
  className,
  title,
  min = 0,
  max,
  "aria-label": ariaLabel,
  zeroPriceWarning,
}: Props) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(displayValue(value));
  const [seenValue, setSeenValue] = useState(value);
  const [inlineError, setInlineError] = useState("");
  if (!focused && value !== seenValue) {
    setSeenValue(value);
    setText(displayValue(value));
  }

  function commitNumber(next: number) {
    const result = resolveMoneyCommit(next, { min, max, prior: value });
    if (!result.ok) {
      const message = formatMoneyCommitRangeError(result.reason, { min, max });
      onRangeError?.(message);
      setText(displayValue(value));
      setInlineError(moneyInlineErrorAfterRejectedCommit());
      return;
    }
    setInlineError("");
    onCommit(result.value);
    setText(displayValue(result.value));
  }

  function tryEvaluate(raw: string): boolean {
    const result = evaluateMoneyFieldExpression(raw);
    if (!result.ok) return false;
    commitNumber(result.value);
    return true;
  }

  function finishEdit(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) {
      commitNumber(0);
      return;
    }
    if (tryEvaluate(trimmed)) return;
    const plain = Number(trimmed.replace(/,/g, ""));
    if (Number.isFinite(plain)) {
      commitNumber(plain);
      return;
    }
    setText(displayValue(value));
    setInlineError(moneyInlineErrorAfterRejectedCommit());
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "=" && e.key !== "Enter") return;
    e.preventDefault();
    const raw = e.key === "=" ? text : text;
    if (!tryEvaluate(raw)) {
      if (!looksLikeMoneyExpression(raw)) finishEdit(raw);
    }
  }

  const showZeroWarning =
    Boolean(zeroPriceWarning) && !focused && !inlineError && round2(value) === 0;

  return (
    <div className="min-w-0">
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        data-line-field={dataLineField}
        value={focused ? text : displayValue(value)}
        aria-invalid={inlineError ? true : undefined}
        onFocus={(e) => {
          setFocused(true);
          setInlineError("");
          setText(displayValue(value));
          e.currentTarget.select();
        }}
        onBlur={() => {
          setFocused(false);
          finishEdit(text);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          if (/[a-z]/i.test(raw)) {
            const message = "Sell price must be a number";
            setInlineError(message);
            onRangeError?.(message);
            return;
          }
          if (/[+\-*/%=()]/.test(raw)) {
            setText(raw.replace(/[^0-9.,+\-*/%()\s=]/g, ""));
            onDraftChange?.();
            return;
          }
          setInlineError("");
          setText(sanitizeSignedMoneyDraft(raw));
          onDraftChange?.();
        }}
        onKeyDown={onKeyDown}
        className={className}
        title={
          title
            ? `${title} · type 4+4 or 400+18% then =`
            : "Type 4+4 or 400+18% then press ="
        }
        aria-label={ariaLabel}
      />
      {inlineError ? (
        <p className="mt-0.5 text-[10px] leading-snug text-red-700">{inlineError}</p>
      ) : showZeroWarning ? (
        <p className="mt-0.5 text-[10px] leading-snug text-amber-900">{zeroPriceWarning}</p>
      ) : null}
    </div>
  );
}