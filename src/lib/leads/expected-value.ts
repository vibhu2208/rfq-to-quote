import { z } from "zod";

export const LEAD_EXPECTED_VALUE_ERROR =
  "Expected value must be a number greater than or equal to 0.";

export function leadExpectedValueFieldError(
  value: number | null | undefined
): string | null {
  if (value === undefined || value === null) return null;
  if (!Number.isFinite(value) || value < 0) return LEAD_EXPECTED_VALUE_ERROR;
  return null;
}

/** PATCH / POST bodies that allow null to clear the field. */
export const leadExpectedValuePatchZod = z
  .number()
  .nullable()
  .optional()
  .refine(
    (v) => v === undefined || v === null || (Number.isFinite(v) && v >= 0),
    { message: LEAD_EXPECTED_VALUE_ERROR }
  );

/** POST create — omitted when unset; never negative. */
export const leadExpectedValueCreateZod = z
  .number()
  .optional()
  .refine((v) => v === undefined || (Number.isFinite(v) && v >= 0), {
    message: LEAD_EXPECTED_VALUE_ERROR,
  });

/** Blur/submit helper for number inputs (empty string → null). */
export function parseLeadExpectedValueInput(
  raw: string
): { ok: true; value: number | null } | { ok: false } {
  if (raw.trim() === "") return { ok: true, value: null };
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return { ok: false };
  return { ok: true, value: n };
}