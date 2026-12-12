# Description Growing Textarea Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the quote line Description field the same auto-grow + vertical resize behavior as the Item field.

**Architecture:** Replace the Description `<input>` in `quote-builder.tsx` with a `<textarea>` that mirrors the existing Item (`aliasName`) rows formula and growing field classes. No new state, schema, or preview/PDF changes.

**Tech Stack:** Next.js / React, Tailwind CSS classes already used in the quote builder.

## Global Constraints

- Mirror Item behavior only (Approach 1 from the design spec).
- Do not extract a shared component.
- Do not change preview, PDF, or email rendering.
- Keep Description `min-w-[10rem]`, aria-label, placeholder, and title.

---

### Task 1: Swap Description input for growing textarea

**Files:**
- Modify: `src/components/quote-builder.tsx` (Description cell, ~lines 4523–4533)
- Spec: `docs/superpowers/specs/2026-12-12-description-growing-textarea-design.md`

**Interfaces:**
- Consumes: `line.description`, `updateLine(idx, patch)`, `field` class constant
- Produces: multi-line editable Description cell with auto rows 2–8 and `resize-y`

- [x] **Step 1: Replace Description `<input>` with Item-style `<textarea>`**

Replace the Description cell content with:

```tsx
<td className="px-2 py-1.5 align-top">
  <textarea
    value={line.description}
    onChange={(e) =>
      updateLine(idx, { description: e.target.value })
    }
    rows={Math.min(
      8,
      Math.max(
        2,
        line.description.split(/\n/).length,
        Math.ceil(line.description.length / 28)
      )
    )}
    aria-label={`Description, line ${idx + 1}`}
    className={`${field} min-h-[2.5rem] min-w-[10rem] w-full resize-y px-2 py-1.5 leading-snug whitespace-pre-wrap break-words`}
    placeholder="Description"
    title="Fetched from the product; edit as needed for this quote"
  />
</td>
```

- [x] **Step 2: Sanity-check the edit**

Confirm Item textarea is unchanged and Description uses `field` (not `cellInput`) with `resize-y`.

- [x] **Step 3: Manual verification**

In the quote builder UI: open a quote with lines, type a long Description and press Enter for a second line — field should grow; drag the bottom edge to resize; preview/PDF still show the text.

(Code review verification: Description matches Item textarea pattern; ReadLints clean. UI smoke test left to user in the running app.)

- [x] **Step 4: Commit**

```bash
git add src/components/quote-builder.tsx
git commit -m "Make quote description cell grow and resize like item."
```
