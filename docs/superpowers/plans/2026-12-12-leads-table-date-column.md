# Leads Table Date Column Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a Date (createdAt) column on the leads table by default; remove Expected revert and Follow-up from defaults (keep pickable).

**Architecture:** Split full column catalog from default visible set; relabel/visibility for createdAt; bump localStorage prefs key to v4.

**Tech Stack:** React, localStorage column prefs, existing leads workbench helpers.

## Global Constraints

- No Prisma / API schema changes
- Drawer follow-ups unchanged
- expected / nextFollowUp remain valid LeadColumnId values for the picker

---

### Task 1: Constants + helpers + prefs key

**Files:**
- Modify: `src/lib/leads/constants.ts`
- Modify: `src/components/leads/leads-workbench-helpers.ts`
- Modify: `src/components/leads/leads-workbench.tsx` (localStorage key + picker source)

- [x] Split `LEAD_COLUMNS` (all) vs `DEFAULT_LEAD_COLUMNS` (no expected/nextFollowUp)
- [x] Label `createdAt` as Date; show from md breakpoint
- [x] Bump prefs to `quoteflow.leadColumns.v4`
- [x] Commit
