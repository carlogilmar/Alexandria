# Sprint 81: The Ledger, work made visible (the Dashboard is gone)

## Why

The Sprint 70/72 Dashboard was a metrics view: KPIs, deltas, a tag breakdown,
tracked time per day. In practice it wasn't useful, because it was built on
data that is usually missing. In the author's database at the time:

| | |
|---|---|
| Tasks | 367 across 155 daily lists; 284 done |
| With tracked time | 44 (12%) |
| With a tag | 49 (13%) |
| Typical time from added to done | about a day |

That isn't a habit to fix: tags and tracked time are useful only for the
tasks that need them. So the replacement had one rule: **it must work fully
with what every task always has** (added, finished, still open), and treat
tags and time as extras that only add detail.

The goal came from *Making Work Visible* (DeGrandis): make finished work
visible (it disappears from memory fast), and show what is piling up and what
is being neglected. The Mirror reflects the knowledge base and the Atlas
structures it; the Ledger is for accountability: what got done, and what is
still waiting.

## How we got here

Mocked up on a Design canvas over several rounds, ending on the author's real
data:

1. **A done wall per day** (Mon–Fri columns of cards, an open-work strip, past
   weeks as rows). Rejected as too close to the Planner: days don't matter
   here, weeks do.
2. **Three hero visualizations for a period overview**: **Bricks** (one brick
   per task, stacked by week), **Lifelines** (each task a line from added to
   done), **Swarm** (dots by finish day, sized by time taken). Bricks chosen:
   the most literal "work made visible", and readable at a glance.
3. Refinements: a year-wide chart that opens at today and scrolls left; Week /
   Month / Period; a single-column list; a hover card; tasks open the real task
   window; a Today button; build-in and pulse animations; **Colour by**; tags
   moved off the chart into the list; then the author's real data.

## What it is

View `ledger`, **⌘9**, a stacked-bricks icon in TopNav, ⌘K "The Ledger".

- **The chart:** one brick per finished task, stacked on the week it was
  finished; a count on top of each column. Open tasks are hollow, pulsing
  bricks on the week of the list they're still on, so stale unfinished work
  shows up back in time. It opens scrolled to today (right edge); scroll left
  for older weeks. Months and years are labelled along the bottom, and a
  dashed Today line with a ping marks now.
  - Hover a brick: a card with the title, the finish day, how long it took,
    tracked time and notes.
  - Click a brick (or a list row): opens the task in the existing task window
    (`app.selectTodo`), so notes render as markdown there.
  - Click a column: selects that week.
  - **Today** button: scrolls back, re-selects this week, clears the filter.
- **Colour by** (shared by the chart and the list, remembered):
  - **Time taken** (default). Same-day tasks stay plain; 2 days pale sand,
    3–7 days amber, 8+ days rust. The shades step in lightness too, not only
    hue. Colour marks the exceptions, not the norm.
  - **Thread**: one colour per thread; no thread stays plain.
  - **None**.
  - Outside the selected period, coloured bricks are faded rather than greyed,
    so the year's pattern stays visible.
- **Threads** are names repeated in task titles ("Swivel", "AMS"), i.e. free
  tags. Click one to filter the chart and the list. They're **suggested**:
  `suggestThreads` counts words across titles, skipping a stopword list of
  generic work words and ticket prefixes (THRT in THRT-161), and needs 3+
  titles. Detection alone can't tell a project from a generic word (the
  author's data ranks "pipeline" and "test01" first), so hover a chip and click
  × to hide a suggestion, or **＋ Thread** to add your own. Both are kept in
  localStorage `ledgerThreads`; up to 6 show at once.
- **The period:** Week · Month · Period (From / To dates), with ‹ ›. A big
  "done" number, one plain sentence ("9 of 14 were finished the day you added
  them, and 1 took more than a week. Busiest: Tue (5)."), and small counters:
  per day for a week (weekends only when something got done), per week for a
  month, per month for a period.
- **The list:** one column, newest first. Each row reads: date, then the title
  (inline `code` badges), then a notes icon, then the tag badges (several per
  task; tinted fill, coloured border, darker text), then tracked time, then
  "took N days" for 8+ days. Rows are tinted by Colour by.
- **Animations:** bricks rise in a left-to-right wave, open bricks breathe,
  the Today dot pings, the selection band glides between periods, hovered
  bricks lift. All off under reduced motion. Light and dark are both styled
  (CSS variables on `.ledger`).

## Also: full-width views hide the sidebar

Opening the Atlas, the Ledger or the Mirror hides the sidebar; leaving brings
it back if it was showing; ⌘\ still toggles it. A per-component
mount/unmount approach was rejected: going straight from one wide view to
another could restore the sidebar in between. (First built as a `WIDE_VIEWS`
`$effect` in `routes/+page.svelte`; moved into the store later, see below.)

## Data

- **No migration, no table.** `get_ledger()` (`commands/search.rs`, read-only)
  returns every task on a daily list plus **finished backlog tasks** (finished
  work counts wherever it lived; open backlog tasks were never scheduled, so
  they stay out), with `has_notes` computed in SQL, and the tag links
  (`TodoTag`, grouped client-side). One call, everything; the view groups by
  week. Models `LedgerTask` / `LedgerData`; 1 test.
- `$lib/ledger.ts` (pure): `buildModel` turns tasks into day indexes counted
  from the Monday of the first week (at least 12 weeks shown). A task's start
  is the earlier of its creation and its list's date; `dur` is finish minus
  start; open tasks sit on their list's week and `dur` is how long they've
  waited. Plus `suggestThreads`, `threadRegex` (whole-word, case-insensitive,
  so "AMS" doesn't catch "AMSP"), `isoWeek`.
- Store: `ledger` / `ledgerLoading` / `ledgerStale`, `openLedger`,
  `loadLedger`, `invalidateLedger` (called from `refreshLists` and tag edits,
  where `invalidateDashboard` used to be). The view refetches while stale.

## Removed

`DashboardView.svelte`, `$lib/bubblefield.ts` (the Task Field bubble viz),
`get_dashboard` + `DashboardTask` / `DashboardData` + its test, the store's
dashboard slice, and the `dashboard` view value. ⌘9, the TopNav slot, the
palette and Help entries now point to the Ledger.

## Verification

`svelte-check` 0/0, `pnpm build` clean, `cargo test` 99 passed. `buildModel`
and `suggestThreads` were also run against the author's real database: 31
weeks, 286 finished and 82 open tasks, Week 49 as the current week.

## Later rounds from daily use

- **Inline tags in the list.** Hover a row → **＋ tag**; hover a badge → **×**.
  `app.ledgerAddTag` / `ledgerRemoveTag` patch `app.ledger.tags` in place (no
  refetch, so the chart doesn't replay) and persist through the existing
  `add_tag_to_todo` / `remove_tag_from_todo`. "Tag untagged tasks" shows ＋ tag
  on every untagged row, with a count of untagged tasks in the period.
- **Our own tag picker**, replacing a native `<datalist>`. The datalist looked
  plain, kept its popup open after Enter (an empty focused field shows every
  option in WebKit), saved half-typed text when an option was clicked (the
  click blurs the field before the value lands), and Enter on a
  keyboard-highlighted option saved the typed text instead. Now: ↑↓ move,
  Enter / Tab pick, Esc closes, the last option creates a new tag; each tag
  shows its colour dot and use count; only tags some task still uses are
  offered (most-used first) and the task's own tags are left out. Clicking
  away closes WITHOUT saving.
- **The whole row opens the task** (except the tag controls), with an accent
  hover overlay (an inset box-shadow, so it shows over a row's own tint).
- **Theme colours.** The Ledger first used a fixed ink colour and warm greys.
  Now bricks are the accent; Time taken is a ramp of the accent mixed toward
  the text colour (heavier = slower, by lightness), the done box and badges are
  accent-based, and the page sits on the app's own background with neutral
  greys. Thread colours, tag colours and the rust "still open" stay fixed on
  purpose.
- **The sidebar collapses EVERY time** the Atlas, Ledger or Mirror opens (it
  used to only on entry from an ordinary view). The rule moved into the store:
  `openAtlas` / `openLedger` / `openMirror` call `collapseForWideView()`, and
  `routes/+page.svelte` calls `app.leaveWideView()` when the view is no longer
  wide, which restores the sidebar if it was showing before.

## Needs a live check by the author

- The chart opens scrolled to today; the hover card follows the pointer.
- Clicking a brick or row opens the task window, and the Ledger refreshes
  after a change there.
- Dark mode.
- Ledger → Mirror → Home: the sidebar hides, stays hidden, and comes back.
- The tag picker with the keyboard (type, ↑↓, Enter).
- The installed app still shows the old Dashboard until `pnpm tauri build`.
