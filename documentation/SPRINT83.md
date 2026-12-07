# Sprint 83: Projects, plus a round Go to and five shortcuts

## Why

The knowledge base had several ways to look at work, and none answered "show
me everything about Weather":

- The **Ledger** measures finished work.
- The **Mirror** reflects everything you made, over time.
- The **Atlas** structures notes, blueprints and boards on a map.
- The **Hub** is a curated index.
- **Tags** label tasks, usually with a ticket.

A **project** is the missing piece: a named thing that work belongs to (AMS
Pipeline, Weather, Alexandria), with one page that gathers its tasks, notes,
blueprints and boards.

Two smaller changes came first in the same sprint: the toolbar's Go to button
became a round, hover-open button, and the ⌘-digit shortcuts were cut to the
five things used every day.

## Go to: a round button that opens on hover

`GoToMenu.svelte`:

- The labelled "Go to ▾" button became a **34 px accent circle with a compass
  icon**, no words. The needle turns a quarter-turn while the menu is open.
- **Hover opens and closes it.** Leaving the button or the menu starts a
  220 ms grace timer, so the pointer can cross the 8 px gap. An invisible
  `::before` bridge on the menu covers that gap too. Click still toggles and
  Esc still closes, so it works from the keyboard.
- The full-screen click-catcher behind the menu was removed: closing on hover
  replaces it, and it would have swallowed the mouse-leave.
- **Projects** joined its destinations (eight now).

## Shortcuts: ⌘1–⌘5 only

The Sprint 65 "Stream Deck" set (⌘1–⌘0) had grown into ten bindings, most for
places reached just as easily from Go to or ⌘K. Now only the five daily
surfaces have a ⌘-digit:

| Key | Opens |
|---|---|
| ⌘1 | Today's list (`openTodayList`; never creates one, cf. Sprint 11) |
| ⌘2 | Week planner |
| ⌘3 | The Hub |
| ⌘4 | The Ledger |
| ⌘5 | Focus mode |

- **Unbound:** ⌘6–⌘0. Home, New…, Mirror, Activity, Passwords, Split view and
  Random theme lost their shortcuts; they stay in Go to, ⌘K and the sidebar.
- **Unchanged:** ⌘\ (sidebar), ⌘K, `?` and Esc.
- **⌘1 with no list for today** flashes "create it with the sidebar's Today
  button". The old message pointed at ⌘N, which no longer exists.
- **Hints updated:** `handleKeydown` in `routes/+page.svelte`, HelpModal, the
  palette hints, the sidebar tooltips (Today, Week, Hub, Focus) and the Go to
  menu.
- **Side fix:** three palette actions returned the boolean of an assignment
  (`() => (x = true)`). That only type-checked while the entry also carried a
  `hint`, so removing the hint surfaced the errors; they now use block bodies.

## Projects

### How we got here

Discussed first, then mocked up on a Design canvas with the author's real
titles:

1. The index.
2. A project page.
3. The chip on each kind of item.
4. Projects in the Ledger, Go to, ⌘K and the Library.

The author's changes:

- **One project per item.** A clear answer to "where does this belong?", and a
  clean split from tags:
  - **Project** = the bigger thing the work belongs to.
  - **Tags** = what kind of work, or which ticket.
- **Keep projects out of the Ledger.** It already does its job, and projects
  should stand on their own. Screen 4 was replaced, and the project page lost
  its "Open in Ledger" link.
- **The Library is where filing happens.** Everything existing starts without
  a project, so the Library got the project chip on every row (like the
  Ledger's inline tags), a separate **Every task** button (tasks are
  ephemeral, so not a type chip), and a **No project** filter for one-pass
  cleanup.

### Data (migration `0037_projects.sql`)

- `projects(id, name, color, status, brief, created_at, updated_at)`.
  - `status` is `active | paused | done` (a CHECK constraint; the table is
    new, so this is safe).
  - `brief` is plain text.
- `project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL` added to
  `todos`, `notes`, `blueprints` and `feedback_boards`.
  - Plain additive `ALTER`s, each with a partial index (`WHERE project_id IS
    NOT NULL`).
  - The pool runs with `foreign_keys(true)`, so **deleting a project un-files
    its items** instead of deleting them.
- **No entity model changed.** `sqlx::FromRow` ignores the extra column, so
  every `SELECT *` into `Todo`, `Note` and the rest keeps working. Links are
  read separately instead.

### Backend: `commands/projects.rs`

Seven commands:

| Command | What it does |
|---|---|
| `list_projects` | All projects, by name (case-insensitive). |
| `create_project(name)` | Takes the first palette colour no project uses yet (10 colours). |
| `update_project(id, patch)` | Patches name, colour, status or brief; validates status. |
| `delete_project(id)` | Deletes; items stay, with no project. |
| `list_project_links` | One `UNION ALL` of every filed item: `{kind, entityId, projectId}`, kind = `task \| note \| blueprint \| board`. |
| `set_item_project(kind, entityId, projectId?)` | Files an item (or un-files it with null). The kind maps to a fixed table name, never interpolated from input. It does NOT touch `updated_at`, so filing doesn't reorder the Library. |
| `list_task_rows` | Every task on any non-archived list, daily or backlog, newest first (backlog tasks by creation date), with `has_notes` and `project_id`. Model `TaskRow`. |

Two tests cover colours, validation, ordering, link/unlink, bad kinds, and
delete-keeps-items.

### Store

- **State:**
  - `projects`
  - `projectLinks`: `"kind:id"` → project id
  - `taskRows`, `taskRowsLoaded`, `taskRowsStale` (`refreshLists` marks it
    stale)
  - `selectedProjectId`
- **Views:** `projects` and `project`, with `NavLoc`, back and the breadcrumb
  handled.
- **Methods:** `loadProjects` (in `init`), `openProjects`, `openProject`,
  `newProject`, `patchProject`, `removeProject` (confirm dialog),
  `projectOf` / `projectIdOf`.
- **`setProject(kind, id, pid)`:** optimistic; patches the link map and
  `taskRows`, and reverts on error.
- **`newInProject(kind, pid)`:** creates a note, blueprint or board through
  the existing paths, then files it. (Tasks aren't created here; see Later
  rounds.)
- **`setProjectPinned(id, pinned)`:** pins a project to the sidebar.

### UI

- **`ProjectPicker.svelte`: the chip.** One control used everywhere.
  - Shows a tinted chip in the project's colour, or a dashed "＋ project".
  - Opens a keyboard picker: ↑↓, Enter/Tab, Esc; search; "No project"; and
    "Create '…'" for a new name.
  - Done projects drop out of the picker unless they're the current one.
  - The popover is `position: fixed` and **mounted on `<body>`**. The task
    window (`backdrop-blur`) and the blueprint header would otherwise become
    its containing block, and its clicks never reach a clickable row
    underneath.
  - It's placed in:
    - the note banner, next to the id chip;
    - the task window, as a **Project** row above Tags;
    - the blueprint title overlay;
    - the board header;
    - Library rows.
- **`ProjectsView.svelte`: the index.**
  - **＋ New project** opens an inline field, since `window.prompt` is a no-op
    in the webview.
  - **Active / Paused / Done** filters the cards.
  - Each card shows:
    - a colour bar and an initials tile;
    - its status;
    - a two-line brief;
    - finished tasks per week over the last 14 weeks;
    - open / done / notes / blueprints / boards counts;
    - a last-activity line. An active project with open tasks and 3+ quiet
      weeks says "Quiet for N weeks · M tasks still open" in orange.
- **`ProjectView.svelte`: the project page.**
  - **Header band** in the project's colour:
    - click the tile for a colour swatch menu;
    - click the name to rename;
    - a status menu (Active / Paused / Done + Delete project…);
    - click the brief to edit (⌘↩ or blur saves, Esc cancels);
    - "since" date and counts;
    - weekly **bricks** for the last 18 weeks: filled = finished that week,
      hollow = open on its list's week (backlog: this week), orange = open
      2+ weeks.
  - **Work:** In progress, To do
    (oldest first, with "waiting Nd" from 7 days), Recently done (6, then
    "Show all"). A row opens the task window.
  - **Notes / Blueprints / Boards:** newest first. (How items get here changed;
    see Later rounds.)
- **`$lib/projects.ts` (pure):** `contentOf`, `weeklyBricks`, `lastActivity`,
  `waitingDays`, `agoText`, `initials`, `PROJECT_COLORS` (same order as the
  backend palette), `STATUS_LABEL`.
- **Library:**
  - The project chip sits next to each title. The row became a
    `role="button"` div, because a button can't hold the chip's button.
  - **Every task** (accent-tinted, after a divider) lists `taskRows` 25 at a
    time, with status box, title (with `code` badges), chip, In-progress
    pill and day.
  - **No project · N** narrows either list to unfiled items.
- **Elsewhere:**
  - **Sidebar:** first a Projects section listing active projects; replaced
    by pinning (see Later rounds).
  - **Go to:** a Projects destination.
  - **⌘K:** a Projects destination, plus each project as a result.
  - **Breadcrumb:** a filed note, blueprint or board shows its project as the
    section, linking to the project page. A project page shows
    "Projects / name".

### Not done (on purpose)

- **Atlas and Mirror:** no project colouring.
- **Ledger:** no project filter (the author's call).
- **Brief:** not markdown.
- **No bulk filing:** the Library's No project filter plus the inline chip
  is the cleanup path.

## Later rounds from daily use

- **Projects pin like everything else.** The sidebar's own Projects section
  is gone. A project page has a **pin** button, and pinned projects join the
  unified Pinned list (drag to reorder, × to unpin), shown with a folder
  icon in the project's colour.
  - Migration `0038_project_pinned.sql` adds `projects.pinned`; `ProjectPatch`
    takes `pinned`.
  - Order lives in `pin_order` with kind `project`.
- **A project gathers existing work instead of creating it.** Daily and
  weekly tasks are created in Today and the planner; the project is where
  they're seen together.
  - **Removed:** the "Add a task to today's list" field.
  - **＋ on each section** (Work, Notes, Blueprints, Boards) opens an
    **attach picker** of items with no project yet:
    - Tasks: in progress, then open, then done, newest first.
    - Notes, blueprints and boards: most recently edited first.
    - It has search and ↑↓ / Enter / Esc, and stays open so several can be
      attached in a row.
  - **A floating "＋ New" button** bottom-right (like a note's Edit button,
    shifted left when split view is open) opens on hover: New note · New
    blueprint · New board, each creating the item already inside the
    project. Click toggles it; Esc or clicking elsewhere closes it.
  - The header's **pin** button uses the same pin icon as notes (amber when
    pinned).
  - **Hover any row for ×** to take it out of the project; the item itself
    stays.
- **⌘5 opens Projects;** Focus mode moved to **⌘0.** ⌘1–⌘4 are unchanged,
  and ⌘6–⌘9 stay unbound. Help, the palette hints, the Go to menu and the
  sidebar's Focus tooltip follow.
- **Home left the Go to menu:** the sidebar logo already goes home, so the
  entry was a duplicate. Go to now lists 7 destinations, Projects first.
- **Status control:** a real button (border, coloured dot, chevron), not a
  badge.
- **Theme colours:** the page's chrome (band, bricks, buttons, hovers,
  status labels) follows the theme accent. Each project's own colour stays
  only as its identity: the initials tile, the card's top bar, the chip and
  the pin icon. "In progress" stays amber, as everywhere else.

## Verification

- `cargo test`: 101 passed (2 new).
- `svelte-check`: 0 errors, 0 warnings.
- `pnpm build`: clean.
- Migration 0037 run on a copy of the real database: applies; deleting a
  project leaves its note with `project_id` NULL.

## Needs a live check by the author

- **Go to:** opens on hover, stays open crossing into the menu, closes on
  leave.
- **⌘1–⌘5;** ⌘6–⌘0 do nothing.
- **Picker placement:** inside the task window and over the blueprint canvas.
- **A full filing pass:** Library → Every task → No project.
- **Project page actions:** ＋ attach on each section (several in a row),
  × to detach, ＋ New for each kind, and pin / unpin plus drag order in the
  sidebar.
- **Dark mode:** the project page and the Library buttons.
- **Rebuild the installed app** (`pnpm tauri build`) once dev has applied
  0037: the older build won't start against it.
