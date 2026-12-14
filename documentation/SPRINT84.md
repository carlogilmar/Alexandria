# Sprint 84: Themes, dark mode, one Hub, and faster task filing

## Why

Sprint 83 made projects useful enough to use every day, and daily use showed
what got in the way:

- **Project pages** put tasks first, while the reason to open a project is its
  notes, blueprints and boards.
- **The Hub and the Library** were two "see everything" places.
- **Themes** had grown into a long list of tints, most unused, and light and
  dark were a separate toggle that fought with dark tints.
- **Filing tasks** needed the detail window, so projects and tags were
  forgotten at creation time.
- **The week planner** couldn't delete tasks, and moving a backlog task to
  Friday meant resizing the window.

No migrations this sprint. One backend change: the old list export was
removed.

## Work references in markdown

`$lib/mdrefs.ts` recognises GitHub pull requests, issues and commits, Jira
tickets and Confluence pages from their plain URLs. Nothing is fetched (the app
stays offline); everything shown comes from the URL itself.

- A link inside a sentence becomes a compact **chip** (`addRefLinks`).
- A link alone on its line becomes a **card**; `[title](url)` gives it a title.
- ```` ```tracker [title] ```` renders a **list** of such links
  (`renderTracker` in `markdownit.ts`).

## Project page: entities first

`ProjectView.svelte`:

- Two tabs, **Overview** and **Tasks**. The header counts notes, blueprints and
  boards only.
- Overview shows notes, blueprints and boards as **lists, not cards** (cards
  were hard to scan with many items): a type tile, title, a meta line (note
  date or "N cards") and the edited time, with a hover × to detach.
- Each group shows 8 items, then "Show all N"; a filter field appears once a
  project has more than 8 items.
- The Tasks tab holds the work list (In progress / To do / Recently done) and
  the weekly bricks beside it.

## One Hub

The Library became the bottom half of **The Hub**:

- `HubView` renders its markdown tabs, then `<LibraryView embedded>` under an
  "Everything" heading.
- The `index`, `blueprints` and `feedback` view values now render `HubView`
  with `focusLibrary` (scrolls to that section) and the right `libraryKind`.
  Their breadcrumb label is "The Hub".
- The Hub left the Go to menu; it already has ⌘3 and the sidebar button. The
  palette's Library entry reads "Everything (in The Hub)".

## Themes

`theme.svelte.ts`, `SidebarFx.svelte`.

Seven themes:

| Theme | Surface | Notes |
|---|---|---|
| **Ink** (default) | black | accent #2563eb |
| Blue | light blue | hue 217 |
| Fireworks | night | canvas fx, accent rose |
| Meteor shower | night | canvas fx, accent blue (unchanged) |
| **Bauhaus** (new) | cream | red / blue / mustard shapes drift, turn and breathe |
| **Bauhaus night** (new) | #15171c | the same shapes on a dark base, cream bar (the Focus look) |
| **Ripple** (new) | #111418 | dot field pulsing outward in orange / sky / rose rings |

The other tints, the aurora sidebar, "Surprise me" / random tint and the
light/dark/system preference were removed.

**Two and three colours per theme.** A tint may carry `accent2` (progress) and
`accent3` (highlights). `applyTint` publishes `--accent`, `--accent-2`,
`--accent-3` (both fall back to the accent) and `--hub-to` (the end of the Hub
button gradient). The Home activity calendar, the project page's progress
marks and Focus mode use them.

The new themes came from four rounds of Design-canvas mockups. Rejected along
the way: themes too close to Meteor (star skies), Lava, Tide, Circuit, Topo,
and Hive (its colours, and no yellow).

**Readability fixes.**

- Bauhaus: pinned rows are full-width **white cards**, and the New… button is
  solid `--accent-2` blue. A translucent veil and white title-only chips were
  tried and rejected first.
- Ripple and Bauhaus night: pinned rows and the Today / Week buttons are solid
  **near-black cards** (#0b0d10; both share the `.fx-ripple` class). The open Today / Week button keeps its blue / teal border.
- Ripple's dots fade toward the top of the rail, so the menu stays clear.

## Dark mode

The author rejected "the theme decides light or dark". Dark mode is now its own
switch: when on, the whole app is black and the themes are set aside (black
sidebar, neutral blue accent, no fx). When off, the chosen theme runs on the
normal light app.

- `darkSetting` is `off | on | scheduled`; the effective `darkMode` is derived
  from it.
- **Scheduled** runs from a start time to an end time. The window may wrap past
  midnight (`inDarkWindow`), and a 60 s timer re-checks it.
- **No Off button.** Picking any theme leaves dark mode:
  - "on" becomes "off";
  - during a scheduled window, dark mode pauses until the window's end
    (`darkPausedUntil`).
- **Setting up a schedule never switches you to dark straight away.** The times
  are drafts until "Start schedule", and the panel warns when the window
  includes the current time. This came from a real bug report: 16:00–12:00 was
  read as "4 pm", but 12:00 is noon.
- The Go to button never shows the scheduled time.
- Old stored values ("1"/"0" and `theme = dark`) are migrated.

## Go to and toolbar

- **Split view** left the Go to menu. It is now a 38 px round icon button next
  to Go to, filled with the accent while open.
- The Go to footer has **Dark** (On / Scheduled panel) and **Theme** (the tint
  list).
- **Easier to hover:**
  - the button grew to 38 px, with an invisible 6 px hit pad;
  - the menu sits closer to the button;
  - leaving starts a 500 ms grace timer (was 220 ms);
  - after a click the menu **sticks** until an outside click, Esc or a
    destination.
- Pinned rows use the pointing-hand cursor; the grab hand shows only while
  dragging.

## Focus mode follows the theme

- Every fx theme runs behind the Focus stage. Bauhaus draws a **stage variant**
  (`SidebarFx stage`): a dark base, a cream bar, shapes scaled to the screen,
  and a 45 % dim layer so the white text reads.
- Ink, Blue and dark mode get an **accent aurora**: the accent plus two
  neighbours mixed from `--accent-2` / `--accent-3`.
- The contribution graph sits on a solid dark card with **opaque** cells (empty
  = #262b36, then accent steps). Translucent cells were unreadable over the
  animations.
- Done marks use `--accent-2`.

## Tasks: tags and projects without the detail window

**While typing** (`$lib/taskinput.ts`, `TaskQuickAdd.svelte`):

- `#tag` adds a tag and `@project` files the task, e.g.
  `Fix login redirect #auth @Mobile`.
- A `#` tag needs a letter, so `#123` ticket numbers stay in the title.
- `@` matches project names case- and space-insensitively (exact, then prefix,
  then contains; active projects first). An `@word` that matches no project
  stays in the title.
- Typing `#` or `@` opens suggestions: ↑↓ to move, Tab / Enter to pick, Esc to
  close.
- An "Adds …" line previews the result; an empty field shows a one-line hint.
- `app.addTodo`, `addWeekTask` and `addWeekBacklogTask` all parse the input, so
  the planner's add fields understand the syntax too (without suggestions).

**On existing rows** (`TodoRow.svelte`, `TagAdder.svelte`):

- The project is the shared `ProjectPicker` chip.
- "＋ tag" opens a tag picker that stays open, so several tags can be added in
  one go. A tag chip shows a × on hover to remove it.
- On rows with no project or tags, the empty pickers appear only on hover.
- Store actions `addTagToTask` / `removeTagFromTask` refresh the list, the
  detail window and the backlog drawer.

## Backlog on the daily list

`ListView` gains a **Backlog** fold-out under the add field. It shows the
backlog's open tasks:

- **＋ Today** (or **＋ Here** on another day) moves a task in.
- Clicking a title opens the task; a hover trash button deletes it.
- Open or closed is remembered (localStorage `listBacklogOpen`).
- Store: `backlogTodos`, `backlogTodoTags`, `loadBacklogTodos`,
  `pullBacklogTodoHere`, `deleteBacklogTodo`. `sendTodoToBacklog` appends to
  the drawer.

## Week planner

- **Delete lives in the task details window**, behind a native confirmation
  ("Delete this task?", Delete / Keep): `app.deleteTaskFromDetail`, available
  wherever the window opens. A hover trash on planner cards was tried first and
  dropped because it was too easy to hit by accident.
- A hover **→ Move to…** menu (Backlog, Mon–Fri, today marked, the current day
  disabled) for moving without dragging.
- **Edge auto-scroll** while dragging: within 90 px of the board's left or
  right edge it scrolls, faster the closer you are. This fixes dragging from
  the Backlog to an off-screen Friday.

## Removed: list export

The list "Export…" menu was removed. It copied or saved a list, a week, a month
or everything as markdown, and dated from before the Ledger.

Removed with it:

- **Store:** `copyCurrent`, `saveCurrent`, `saveRange`, `saveThisWeek`,
  `saveThisMonth`, `saveEverything`, and their helpers.
- **IPC wrappers:** `exportListMd`, `exportRangeMd`, `saveTextFile`.
- **Backend:** the commands `export_list_md`, `export_range_md` and
  `save_text_file`, plus the whole `src-tauri/src/markdown.rs` module and its 6
  tests.
- `commands/export.rs` keeps the file and clipboard helpers that other features
  use (`save_binary_file`, `read_binary_file`, `copy_image_to_clipboard`).

## Checks

- 95 cargo tests pass (101 before, minus the 6 export tests).
- cargo check, svelte-check (0 errors, 0 warnings) and `pnpm build` pass.

These need a live check in the app:

- the canvas animations and Focus stage scaling;
- dark-mode scheduling over real time;
- hover and stickiness of the Go to menu;
- the delete confirmation dialog in the task details window;
- the `#` / `@` suggestions and the tag picker;
- planner edge auto-scroll.

## Deferred

- The Home Today card's progress and checkmarks are still emerald, not theme
  colours.
- The planner's add fields parse `#` / `@` but have no suggestion list.
- Project names that differ only by spaces or punctuation can't be told apart
  by `@`; the first ranked match wins.
