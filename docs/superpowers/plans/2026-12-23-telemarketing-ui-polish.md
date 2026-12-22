# Telemarketing UI Polish Implementation Plan

> **For agentic workers:** Executed inline (user asked to build immediately). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement `docs/superpowers/specs/2026-12-23-telemarketing-ui-polish-design.md`.

**Architecture:** Pure helpers in `src/lib/telemarketing/` (unit-tested), one optional list-API param, then presentational components extracted from `telemarketing-workbench.tsx`. State, URL sync, and fetching remain in the workbench.

**Tech Stack:** Next.js (app router), React client components, Tailwind tokens (`dark-primary`, `dark-secondary`, `mid-green`, `light-green`, `background`), Prisma, Vitest + Testing Library (happy-dom).

## Global Constraints

- No schema changes; only backend change is optional `remindersDueBefore` on `GET /api/telemarketing/contacts`.
- Preserve the user's uncommitted work (portal-based `CallStatusDropdown`, sticky Call Status / Actions columns).
- Existing tests must keep passing: `npm test`.

---

## Phase 1 — List page

### Task 1: Callback badge helper + short labels
- Create `src/lib/telemarketing/callback-badge.ts`: `callbackBadge(reminders, nowMs, endOfDayMs) => { kind: "overdue" | "today"; dueAt: string } | null` and `endOfLocalDay(date) => Date`.
- Add `TELEMARKETING_CALL_STATUS_SHORT_LABELS` to `constants.ts`.
- Test: `src/lib/__tests__/telemarketing-callback-badge.test.ts` (overdue, today, later, none, most-urgent wins, non-pending ignored).

### Task 2: `remindersDueBefore` list param
- Create `parseRemindersDueBefore(raw, now)` in `src/lib/telemarketing/list-query.ts` (invalid → now).
- Use it in `src/app/api/telemarketing/contacts/route.ts` row `reminders` select.
- Test: `src/lib/__tests__/telemarketing-reminders-due-before.test.ts`.

### Task 3: Toolbar + filter chips
- Create `src/components/telemarketing/telemarketing-toolbar.tsx`; wire in workbench; remove gradient card.

### Task 4: Status bar fit
- `call-status-process-bar.tsx`: content-sized `flex-1` steps, short labels below `lg`, status dots.

### Task 5: Table row + calling affordances
- Create `telemarketing-contact-row.tsx` and `alternative-draft-row.tsx`; `InlineEditableCell` `emptyDisplay="dash"`; tel: icon; callback badge; uppercase sort headers; workbench sends `remindersDueBefore`.

### Task 6: Quote Agent icon-only on telemarketing
- `quote-agent-fab.tsx`: hide label when `telemarketingPage`.

## Phase 2 — Mobile

### Task 7: Contact cards + mobile toolbar/status chips
- Create `telemarketing-contact-card.tsx`; render cards below `md`, table at `md+`; filters bottom sheet and "+" menu in toolbar; scrollable status chips.

## Phase 3 — Drawer & modals

### Task 8: Shared modal shell
- Create `telemarketing-modal.tsx`; use for new contact, import, log call, reminder.

### Task 9: Drawer header/banner/tabs/linked
- Quick actions, callback banner with Done, tab counts, linked click-to-call, remove footer.

### Task 10: Log call pills + presets; new contact + import modal upgrades
- Status radio pills, follow-up presets (pure helper `followUpPreset(kind, now)` tested), drag-and-drop CSV, 5-row preview, skip count (pure helper `importRowSkipped(row, mapping)` tested), result toast.

### Task 11: Verify
- `npm test`, `npx tsc --noEmit`, lint changed files, browser check at 1440×900, 1024, and 390 widths.
