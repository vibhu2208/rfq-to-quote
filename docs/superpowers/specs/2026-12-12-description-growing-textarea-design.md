# Description growing textarea

**Date:** 2026-12-12  
**Status:** Approved approach (mirror Item)

## Goal

Give the quote line **Description** field the same expand/resize behavior as the **Item** field: multi-line auto-height from content, plus a vertical drag handle.

## Context

In `src/components/quote-builder.tsx`, Item (`line.aliasName`) is already a `<textarea>` with:

- `rows` clamped between 2 and 8 from newline count and character length
- `resize-y` for manual vertical resize
- Growing field classes (`min-h-[2.5rem]`, `whitespace-pre-wrap`, `break-words`)

Description (`line.description`) is still a single-line `<input>` using `cellInput` (`h-8`).

Preview and PDF already wrap/display multi-line line details; no changes needed there.

## Approach

**Approach 1 — Mirror Item textarea (chosen)**

Replace the Description `<input>` with a `<textarea>` using the same auto-grow + `resize-y` pattern, bound to `line.description`.

Rejected alternatives:

- Shared `GrowingCellTextarea` component — cleaner long-term, unnecessary churn for this change
- CSS-only taller single-line input — does not wrap or allow drag resize

## Change

**File:** `src/components/quote-builder.tsx` (Description cell only)

- Replace `<input value={line.description} …>` with `<textarea>`
- Keep `updateLine(idx, { description: e.target.value })`
- Use the same `rows={Math.min(8, Math.max(2, newlineCount, ceil(length / N)))}` formula as Item (`N = 28`, matching Item unless column width suggests a small tweak)
- Classes: same growing textarea pattern as Item, keep Description’s `min-w-[10rem]`
- Preserve existing `aria-label`, `placeholder`, and `title`

## Out of scope

- New React state or persistence for height
- Schema / API changes
- Preview, PDF, or email layout changes
- Extracting a shared textarea component

## Success criteria

- Description starts at least 2 rows tall and grows with content up to 8 rows
- User can drag the bottom edge to resize vertically
- Long descriptions wrap and remain editable in the cell
- Item behavior unchanged
- Preview/PDF continue to show description text as today
