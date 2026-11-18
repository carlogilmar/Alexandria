# Sprint 76 — The Week Planner as a board

Reshaped the Sprint 74 Week Planner from stacked vertical day sections into a
**kanban board with day columns**. Motivation (the author): feedback boards were
used to follow ticket work-in-progress, but tasks turned out more useful to
track — so the planner should borrow the boards' structure. Frontend-only; no
backend, IPC, store, or migration change.

## Decision — day columns, not status columns

Three options were weighed: columns by **status** (Backlog · To do · In progress
· Done), columns by **day** (Backlog · Mon … Fri), or a toggle between both. The
author chose **day columns**: the planner stays a *planning* surface (drag a task
to another day), and status rides on each card as a pill. A status board remains
a possible follow-up.

This reverses Sprint 74's "vertical over horizontal" call. That call was made so
long task text reads in full; the board keeps that property by letting card
titles **wrap** (`line-clamp-4`) instead of the old single-line ellipsis rows.

## `PlannerView.svelte`

- **Layout**: `h-full` flex column; a horizontal row of six columns — **Backlog
  first**, then Mon–Fri (3-letter day + date). Columns are `flex-1 basis-0
  min-w-[220px]` so they fill the width and scroll horizontally when narrow; each
  column scrolls vertically on its own (same shape as `FeedbackBoardView`).
- **Column header**: uppercase day label, date, "Today" pill, accent count pill
  (`done/total` per day, plain count for Backlog). Today ring, past dimmed, and
  the dashed accent Backlog look are kept (`.planner-col.is-today/is-past/
  is-backlog`).
- **Cards** (`.planner-chip`, now a vertical card): checkbox + wrapping title
  (`taskTitleHtml` badges) on top; a meta row of pills below — amber **In
  progress** (WIP cards also get an amber left border), indigo **tracked time**
  (`fmtWork(liveWorkSeconds(todo))`), and coloured tags.
- **Add**: a "＋ Add a task…" input pinned to the bottom of every column.
- **Removed**: the collapsible sections + Expand all / Collapse controls
  (`openState`/`isOpen`/`toggleSection`/…) — nothing to collapse on a board.
- **Unchanged**: data (`get_week`), drag & drop (pointer-based, ghost + drop
  highlight; drop target selector is now `.planner-col[data-day]`), click opens
  the Inspector modal + week reload on close, week navigation, all store actions.

## CSS (`app.css`)

`.planner-sec*` renamed to `.planner-col*` (same panel/today/backlog/past/drop
styles); the `.planner-head` hover rules were dropped.

svelte-check (0/0) + build pass. Needs a live `pnpm tauri dev` run for the board
layout and DnD between columns.

Deferred: reorder within a day, start/pause the timer from a card, a status-board
mode, a weekly status summary.
