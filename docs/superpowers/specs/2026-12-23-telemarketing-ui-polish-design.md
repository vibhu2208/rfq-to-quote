# Telemarketing UI polish

**Date:** 2026-12-23
**Status:** Design approved in conversation; awaiting spec review
**Scope:** `/telemarketing` list page, contact drawer, and its modals. UI-first; one small list-API addition.
**Builds on:** `2026-11-19-telemarketing-workbench-ui-design.md` (platform tokens, chevron bar, table owns remaining height — all still apply)

## Goal

Make the Telemarketing section calmer, denser, and faster to work from: a toolbar that never wraps into a tall card, a status bar that fits without scrolling, a cleaner table with call affordances (click-to-call, callback-due badges), a real mobile layout, a drawer with quick actions, and modals that guide the user.

## Problems observed (current UI)

- Toolbar wraps to two rows below ~1200px; the gradient card eats vertical space, leaving ~1 visible table row on short viewports.
- Call-status chevrons have `min-w-[11rem]` each, so later steps (Couldn't Connect, Not Interested, Move to Lead) sit behind a horizontal scrollbar.
- Sortable headers render mixed case (`Company`, `Name`) while plain headers are uppercase (`PHONE`, `EMAIL`) — Tailwind preflight sets `text-transform: none` on buttons.
- Company column is 16rem with the "+ alternative" button far from the name; every empty email shows underlined "Add email".
- Quote Agent FAB overlaps Email / Call Status / Actions columns.
- No click-to-call; no row-level signal that a callback is due/overdue.
- Drawer has no header quick actions; Log call is buried in the Calls tab; full-width "+ Reminder" footer; linked-contacts table has a constant "Alternative" column.
- New contact / import modals: text-link actions, no step indicator, no row preview, "Drop CSV here" does not accept drops, import closes with no feedback.
- `telemarketing-workbench.tsx` is ~1,800 lines mixing toolbar, rows, drafts, and both modals.

## Delivery

Three phases, each verified in the browser before the next:

1. **List page** — toolbar, status bar, table, calling affordances, FAB, component extraction.
2. **Mobile** — card list and collapsed toolbar below `md` (768px).
3. **Drawer & modals** — drawer header/body, log-call, new-contact, import, shared modal shell.

---

## Phase 1 — List page

### Toolbar

- Line 1: phone icon + "Telemarketing" title + "Updating…" indicator on the left; **Import** (secondary, bordered) and **New contact** (primary, `bg-dark-secondary text-background`) on the right.
- Line 2: search (`flex-1`, grows), **Active | Archived** segmented toggle (replaces "View:" select), **Source** select, **Filters** button.
- Filters button shows a numeric count badge of active popover filters (assignee, district, board, other tag) instead of "On". Popover contents and mutual-exclusion behavior of district/board/other tags are unchanged.
- Active-filter chips row (only rendered when any popover filter or source ≠ All): one removable chip per filter (e.g. `Assignee: Ravi ×`, `District: Pune ×`), plus "Clear all" which calls the existing `clearListFilters`.
- Remove the gradient card wrapper and `max-h-[34dvh]` scroll container; toolbar sits on the page background with no card.

### Call-status bar

- Remove fixed `min-w-[11rem]` / `sm:min-w-[10.5rem]`; steps size to content with consistent horizontal padding and `flex-1` so the bar fills the width when there is room.
- Below `lg`, show short labels with the full label in `title`: No action, Connected, Callback, No answer, Not interested, Lead. (Mapping lives next to `TELEMARKETING_CALL_STATUS_LABELS` as `TELEMARKETING_CALL_STATUS_SHORT_LABELS`.)
- Each step shows a status dot using `STATUS_DOT_CLASS` (All has none).
- Horizontal scroll remains as a fallback only if content still cannot fit.

### Table

- All header cells share one style: `SortHeader` buttons get `uppercase tracking-wide` so they match plain headers; sort arrow is a fixed-width slot so labels don't shift.
- Column widths: S.No `w-10` muted; Company ~13rem; others unchanged unless needed for fit.
- "+ alternative" button sits inline right after the company text, `opacity-0 group-hover:opacity-100 focus-visible:opacity-100` (still keyboard-reachable).
- Empty phone/email cells: render a muted "—"; on row hover/focus show the existing "Add phone"/"Add email" action. `InlineEditableCell` gets an option for this (e.g. `emptyDisplay="dash"`).
- Row padding `py-2` (from `py-1.5`) and a clearer hover background.

### Calling affordances

- Phone cell: a small phone-icon `<a href="tel:…">` button before the number. The number itself remains the inline-edit trigger. Icon has `aria-label="Call {name or company}"` and `stopPropagation` so the row drawer doesn't open.
- Callback badge next to the status pill in the Call Status column:
  - **Overdue** (rose): a pending reminder with `dueAt < now`.
  - **Due today** (amber): a pending reminder with `now ≤ dueAt ≤ end of local today`.
  - Only the most urgent badge shows per row; `title` shows the due time via `formatTelemarketingInstant(…, { withTime: true })`.
  - Badge logic is a pure helper in `src/lib/telemarketing/` with unit tests (overdue, due-today, later, none, multiple reminders → most urgent).

### List API change (only backend change)

- `GET /api/telemarketing/contacts` accepts optional `remindersDueBefore` (ISO string).
- When present and valid, the per-row `reminders` select uses `dueAt: { lte: remindersDueBefore }`; otherwise it keeps today's `lte: new Date()`.
- The client sends the end of the user's **local** day (server runs in UTC on Render, so the server must not compute "today").
- Invalid values are ignored (fallback to now), not a 400. Covered by a route test.

### Quote Agent FAB

- On `/telemarketing*` (`quote-agent-fab.tsx` already computes `telemarketingPage`), render an icon-only round button (sparkles icon, `aria-label="Open Quote Agent"`) instead of the labeled pill. Panel behavior unchanged.

### Component extraction (behavior-preserving)

Move out of `telemarketing-workbench.tsx` into `src/components/telemarketing/`:

- `telemarketing-toolbar.tsx` — toolbar, filters popover, active-filter chips (props: current filter values + setters, users, tag partitions, counts, callbacks for Import/New).
- `telemarketing-contact-row.tsx` — current `renderRow` (props: row, index offset, child flag, expanded state, users, handlers).
- `alternative-draft-row.tsx` — inline alternative draft row.

State, URL sync, fetching, and API calls stay in the workbench.

---

## Phase 2 — Mobile (below `md`)

- **Contacts as cards** (desktop keeps the table):
  - Top: company (bold) + role (small uppercase), status pill (existing `CallStatusDropdown`) on the right.
  - Middle: contact name; **Call** button (`tel:` link, prominent) and email link when present; callback badge.
  - Footer (muted): assignee name or "Unassigned", added date.
  - Tap card → open drawer. Status dropdown, call, and email controls stop propagation.
  - Inline editing is not offered on cards (edit in the drawer).
  - Linked-contact count shown as "+N linked" text that opens the drawer on the Linked tab.
- **Toolbar collapses:** full-width search; one **Filters** button opens a bottom sheet containing Active/Archived, Source, and the popover filters; Import and New go under a single "+" menu.
- **Status bar:** horizontally scrollable pill chips with `snap-x`, same counts and colors; not chevrons.
- Pagination stays at the bottom, compact.

---

## Phase 3 — Drawer & modals

### Drawer

- **Header:** name (title), company · role subtitle, close button. Quick-action row:
  - **Call** — `tel:` link; disabled with tooltip when no phone.
  - **Log call** — opens existing log-call modal.
  - **Reminder** — opens existing reminder modal.
  - **Move to lead** — opens existing confirm.
- Remove the full-width "+ Reminder" footer.
- **Callback banner:** when the contact has a pending reminder that is overdue or due today, show a rose/amber banner under the header with type, due time, notes snippet, and a **Done** button (existing `completeReminder`).
- **Details:** merge meta strip (source, status, assignee, tags) and the Contact Details accordion into one grid; keep inline edit behavior and copy button. Keep the short-viewport auto-collapse behavior.
- **Tabs** show counts: `Calls 3`, `Reminders 1`, `Timeline`, `Linked 2`.
- **Linked tab:** drop the "Relation" column; phone values are click-to-call.
- `Escape` layering (`hasTelemarketingDrawerInnerEscapeLayer`) must keep working for every inner layer.

### Log call modal

- Status as a row of selectable pills (from `LOG_CALL_STATUSES`, colored with `STATUS_CLASS`) instead of a `<select>`; keyboard accessible as a radio group.
- Follow-up presets above the picker: **Tomorrow 10:00**, **In 3 days 10:00**, **Next week 10:00** (local time); picker still available. Existing future-date validation unchanged.

### Shared modal shell

- One `TelemarketingModal` component (title, optional description/step indicator, scrollable body, sticky footer) used by: new contact, import, log call, add reminder. Footer buttons: secondary bordered **Cancel/Back**, primary **Save/Next**. Escape/backdrop dismissal via existing `dialog-dismiss` helpers, with a `dismissDisabled` flag while submitting.

### New contact modal

- Labeled fields in a 2-column grid (Name, Company, Role, Assignee, Phone, Email); "Phone or email is required" hint shown once at top.
- Each contact after the first has a remove (trash) button.
- **Add another contact** is a bordered button, not a text link.
- Existing validation and per-row error mapping unchanged.

### Import modal

- Step indicator: **Upload → Map columns → Review**.
- Upload: drop zone accepts drag-and-drop (`onDragOver`/`onDrop`) as well as click; "Assign all to" select kept.
- Map: two-column layout (field label → CSV column select) with auto-guessed values as today; show required-hint for phone/email.
- Review: table preview of the first 5 mapped rows; count of rows missing both phone and email flagged as "will be skipped"; summary "N will be imported, M skipped".
- On import: Import button shows busy state. The import API already returns `{ created: string[], errors, total }`; on success toast `Imported {created.length} of {total} contacts` (append `· {errors.length} skipped` when non-zero) and close; on a non-OK response toast the API error and keep the modal open.

---

## Out of scope

- New call statuses, schema changes, or new API endpoints.
- A calling-mode / queue workflow.
- Leads, Campaigns, or other pages (except the Quote Agent FAB's telemarketing variant).
- Changing import parsing/mapping logic or server-side import behavior.

## Files expected to change

- `src/components/telemarketing/telemarketing-workbench.tsx`
- New: `telemarketing-toolbar.tsx`, `telemarketing-contact-row.tsx`, `alternative-draft-row.tsx`, `telemarketing-contact-card.tsx`, `telemarketing-modal.tsx`
- `call-status-process-bar.tsx`, `inline-editable-cell.tsx`, `status-chip.tsx` (if badge styles live there), `telemarketing-contact-drawer.tsx`
- `src/lib/telemarketing/constants.ts` (short labels), new callback-badge helper + tests
- `src/app/api/telemarketing/contacts/route.ts` (`remindersDueBefore`) + route test
- `src/components/quote-agent-fab.tsx` (icon-only on telemarketing)

## Acceptance criteria

1. At 1440×900, toolbar occupies at most two compact lines with no card wrapper, and all seven status steps are visible without horizontal scrolling.
2. At 1024px wide, status steps fit using short labels (full label on hover).
3. All table headers render in the same case; sort arrows don't shift labels.
4. Phone icon opens `tel:` without opening the drawer; clicking the number still edits it.
5. Rows with an overdue pending reminder show **Overdue**; rows with one due later today (local) show **Due today**; otherwise no badge.
6. Quote Agent shows icon-only on `/telemarketing` and does not cover the Call Status or Actions columns at 1440×900.
7. Below 768px, contacts render as cards with a working Call button; filters open in a bottom sheet; status chips scroll horizontally.
8. Drawer header quick actions (Call, Log call, Reminder, Move to lead) work; footer reminder bar is gone; callback banner's Done completes the reminder.
9. Import accepts a dropped CSV, previews 5 rows, reports skipped rows, and toasts the result.
10. Existing tests pass; new helper and route tests pass; existing filters, pagination, URL sync, expand/alternatives, assign, archive, and drawer Escape layering still work.
