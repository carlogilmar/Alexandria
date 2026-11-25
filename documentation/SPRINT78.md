# Sprint 78: a simpler Library, voice in the Mirror, the week in Focus, Storyboards removed

This sprint came from day-to-day feedback. It has four threads: the Library
rebuilt around "what have I made, and what's newest", voice notes added to the
Mirror, a read-only week board in Focus mode, and the retirement of Storyboards.

## 1. The Library, simplified

**Problem (the author's words):** the Library was "the worst feature in
Alexandria: not useful, complex, confusing". It had:
- a grid/list toggle and a sort menu;
- a "+ New" button that duplicated the sidebar's;
- Pinned and per-type section headers;
- coloured card borders;
- rename, archive and delete on every card;
- nine filter chips.

There was a lot of content but no clear structure.

**Decision:** three directions were mocked up on a Design canvas:
- **A**, the latest ten plus chips that show counts;
- **B**, one shelf per type;
- **C**, total tiles plus an activity timeline.

The author picked **A**.

`LibraryView.svelte` was rewritten:
- **Header**: the title, one line of subtitle, and a "Find by title…" search.
- **Counting chips**: All · Notes · Blueprints · Boards, each showing its
  count. The chips do two jobs, answering "how much have I made" and filtering,
  so no separate stats area is needed. Pinned was dropped as a chip because
  pins already live in the sidebar.
- **Latest activity**: a card listing the **ten most recently updated** items
  (sorted by `updatedAt`) as simple rows. Each row shows a type-coloured letter
  tile, the title (with `#tag` badges for boards), a pin mark if pinned, the
  type, a size measure (nodes for blueprints, cards for boards; nothing for
  notes, whose summary has no size) and a relative time ("12 min ago" ·
  "3 h ago" · "Yesterday" · "Mon" · "Nov 21").
- **"Show all N →"** expands the list; changing the filter or the search
  collapses it back to ten.
- **Row actions on hover only**, sitting over the date: pin/unpin, archive,
  delete.
- **Archived** is a small link at the end of the chips (shown only when
  something is archived). It switches to the archived list, where the actions
  are restore and delete.
- **Removed**: the + New button (the sidebar's New… is the only create
  entry), grid/list, sort, rename (use each editor), section headers and card
  borders.
- **Kept**: the `initialKind` prop, so ⌘2 and ⌘5 still open the Library
  pre-filtered. Store actions are unchanged.

## 2. Voice notes in the Mirror

Voice notes are a new orb type (`kind = "voice"`).

- **Backend:** `get_mirror` adds a query on `voice_notes LEFT JOIN lists`.
  - The mass is the number of seconds recorded (`duration_ms / 1000`).
  - The title is the title of the list the note was recorded on.
  - The Mirror test gained a voice-note assertion.
  - No migration.
- **Frontend:**
  - `MirrorKind` gains `"voice"`.
  - Voice orbs float **above** the terrain with the notes (they are spoken
    notes), through an `above(kind)` helper used for the beeswarm and the stems.
  - They take one of the five complement colours.
  - They get an extra **halo ring** that echoes the daily list's voice orb.
  - The tooltip meta reads "m:ss recorded".
  - Clicking one opens the list the note was recorded on, looked up through
    `app.voiceNotes`. If that list is gone, a flash message says so.
  - The legend and caption were updated.

## 3. Focus mode: a read-only week board

**Problem (the author):** "I love Focus mode but I don't use it." The fix was
to bring the week planner into it, read-only.

- A **Today / Week** switch sits under the clock (`app.focusView`). The choice
  persists in `localStorage` under `focusView`, and the default is **Week**.
- **Week** shows Mon–Fri of the current week as glassy columns:
  - **today's column** is wider (`flex 1.7`), brighter and outlined;
  - other days are dimmed, and past days more so;
  - cards are sorted with WIP first, then open, then done;
  - WIP cards keep their amber live timer, and done cards are struck through
    with a check;
  - each column has a done/total count;
  - on narrow windows the columns stack, with today first.
- The board has **no actions**: planning stays in the Week planner.
- The Backlog column is deliberately left out so the board stays about this week.
- **Today** is the previous list view, unchanged.
- **Store:** `focusWeek` (separate from the planner's `week`, so the planner's
  week navigation is never disturbed), `setFocusView(v)` and
  `loadFocusWeek()`. `loadFocusWeek()` reads Mon–Fri through the existing
  `get_week` and never creates a list. It runs on entry and whenever you switch
  to Week.

## 4. Storyboards removed

Powered markdown (` ```blueprint `, ` ```flow `, ` ```timeline `, ` ```stages `,
and so on) now covers small diagrams inside notes, so the Storyboards entity
(Sprint 43) was retired.

- **Database**: migration `0034_drop_storyboards.sql` drops
  `storyboard_edges`, `storyboard_nodes`, `storyboard_pages` and `storyboards`,
  plus their indexes, and deletes `pin_order` rows with
  `kind = 'storyboard'`. **The data is intentionally discarded.** Migration
  `0024` is kept so sqlx's checksums of applied migrations still match.
- **Backend**: `commands/storyboards.rs` (25 commands) is deleted, along with
  the six `Storyboard*` models and the storyboard entry in the Mirror query.
- **Frontend**:
  - Deleted `StoryboardView`, `StoryboardEditor`, `StoryBoxNode` and
    `StoryIconNode`.
  - Removed the store slice: state, `storyboard`/`storyboards` views and their
    navigation locations, every `*Storyboard*` action, and
    `newEntity("storyboard")`.
  - Removed the IPC types and wrappers.
  - Removed the `storyboard` kind from the Library, sidebar pins,
    AddEntityModal, CommandPalette, Welcome's "Jump back in", MirrorView,
    IdChip, the TopNav Library active-state, the markdown `links`/`cards`
    blocks (`LINK_KIND`, `LINK_ICONS`, `CARD_ENTITY`) and FormattingHelp.
- **Old links**: `storyboard:N` links in notes now show the flash message
  "Storyboards were removed".
- **Kept**: `$lib/storyIcons.ts`, the Lucide and Devicon set. Despite its name,
  it powers the markdown `:name:` icon shortcodes and `IconPicker` (Sprint 44).
  Its header comment now says so.

## Verification

94 `cargo test --lib`, `svelte-check` (0/0) and `pnpm build` all pass. The
author needs to check these live:
- the new Library layout and its hover actions;
- the voice orbs in the Mirror and their click-through;
- the Focus week board over the aurora and fx backdrops, with live WIP timers;
- that migration 0034 applies. Quit the installed app first, then rebuild it
  afterwards (see the Sprint 77 operational notes).

## Deferred

- A size measure for notes in the Library (would need `length(body)` on
  `NoteSummary`).
- Engineering notebook: a stream of task notes plus "promote to note"
  (carried over from Sprint 77).
