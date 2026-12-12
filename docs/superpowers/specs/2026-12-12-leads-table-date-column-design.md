# Leads table Date column (createdAt)

**Date:** 2026-12-12  
**Status:** Approved (Approach 1)

## Goal

On the leads list, show a clear **Date** column for when the lead was created (`createdAt`), and stop showing **Expected revert** and **Follow-up** as default table columns — those details stay in the lead drawer / full lead page.

## Context

- Lead rows are `Rfq` records. Creation time is already stored as `createdAt` (no new Prisma field).
- The table already has a `createdAt` column labeled **Created**, but it is `hidden` until `xl` breakpoints, so it often does not appear.
- **Expected revert** (`expected`) and **Follow-up** (`nextFollowUp`) are in `DEFAULT_LEAD_COLUMNS` and take list space; follow-ups are already managed in `lead-detail-drawer.tsx`.

## Approach

**Approach 1 — Promote `createdAt`, drop revert/follow-up from defaults (chosen)**

Rejected:

- New DB “lead date” field — duplicates `createdAt`
- Rename only — leaves Expected/Follow-up clutter

## Changes

### 1. Date column visibility and label

**Files:** `src/components/leads/leads-workbench-helpers.ts`

- `COLUMN_LABELS.createdAt`: `"Created"` → `"Date"`
- Optional tooltip: clarify it is the lead created-at timestamp
- `COLUMN_CELL_CLASS.createdAt`: show from `md` (or `lg`) up, not only `xl`

### 2. Default columns

**File:** `src/lib/leads/constants.ts`

- Remove `"expected"` and `"nextFollowUp"` from `DEFAULT_LEAD_COLUMNS`
- Keep those IDs in the column type / picker so power users can re-enable them
- Keep `normalizeLeadColumns` mapping for legacy ids

### 3. Saved column prefs

**File:** `src/components/leads/leads-workbench.tsx`

- Bump localStorage key from `quoteflow.leadColumns.v3` → `quoteflow.leadColumns.v4` so existing prefs that include Expected/Follow-up do not override the new defaults
- On load, still fall back through older keys via `normalizeLeadColumns` if desired, **or** only read `v4` and use defaults when missing (prefer: read `v4` only for clean defaults; optional one-time strip of `expected`/`nextFollowUp` when migrating from v3)

**Chosen migration:** Prefer `v4` key; if absent, start from new `DEFAULT_LEAD_COLUMNS` (do not copy v3 prefs that reintroduce the removed columns). Users who customized columns can re-open the picker.

### 4. Unchanged

- Drawer follow-up UI
- Full lead page expected closure editor
- List API select fields (`createdAt`, `expectedClosureAt`, `nextFollowUpAt` may remain for sorting/filters)
- Schema / migrations

## Success criteria

- Leads table shows a **Date** column with the lead’s `createdAt` on typical desktop widths
- Expected revert and Follow-up are not in the default column set
- Drawer still shows follow-ups when a lead is opened
- No database migration required
