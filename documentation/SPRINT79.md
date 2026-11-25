# Sprint 79: Blueprint cards and slides in markdown; planner and sidebar polish

Two new powered-markdown elements, each picked as option A from a Design-canvas
mockup, followed by a round of small fixes from daily use. There is no
migration and no new backend command (the badge reuses `get_week`).

## 1. `{{blueprint N}}`: a blueprint preview card

**Need:** reference an existing blueprint from a note as something visual, not
a bare link. Three options were mocked up: A, a preview card; B, a compact row;
C, a live mini-canvas. The author picked **A**.

C was rejected because a large blueprint becomes unreadable when shrunk to the
note's width. A stays the same size however big the blueprint is, and it can
still be recognised at a glance.

- **Syntax:** `{{blueprint 12}}` alone on a line. It mirrors `{{board N}}`, and
  `addBoardEmbeds` now matches both (`/^\{\{\s*(board|blueprint)[\s:]+(\d+)\s*\}\}$/i`).
  The paragraph is replaced by a `.md-bpref[data-blueprint]` placeholder that
  carries its source range, so the per-block pencil works on it.
- **Hydration:** `hydrateBlueprintRefs(el)` in `markdownit.ts` runs alongside
  `hydrateBoardEmbeds` in MarkdownEditor's hydrate `$effect` and in its
  MutationObserver. Each placeholder is guarded with `data-rendered`. It calls
  `get_blueprint` and renders a `<button class="md-bpref-card">` containing:
  - A **text-free SVG thumbnail** of the real diagram on a dot grid: frames
    (dashed), cards (with their colour bar from `cardAccent`) and straight
    edges between node centres, fitted with `preserveAspectRatio`. Its colours
    come from CSS classes (`.c` `.a` `.f` `.e`), so switching light/dark needs
    no re-hydration.
  - A violet "Blueprint" label, the title, "N cards · M connections · edited
    X" (with a relative time), and "Open blueprint →".
  - A blueprint that is missing or deleted shows "Blueprint N isn't available".
- **Open:** MarkdownEditor's `onPreviewClick` handles `.md-bpref-card` and calls
  `app.openBlueprint`. It's a button, not an anchor, so the generic link-chip CSS
  never applies.
- **IdChip** for `blueprint` now copies `{{blueprint N}}`, as boards copy
  `{{board N}}`.
- **Slash command:** "Blueprint card" (Lists & ideas). There's also a
  FormattingHelp row.
- **Limit:** like board embeds, it only hydrates where MarkdownEditor renders
  (notes, task notes, the Hub), not inside blueprint canvas cards.

## 2. ```` ```slides ````: a centred-text deck

**Need:** slides inside a note, with centred text. Two options were mocked up:
A, a single-slide dark deck; B, a deck with a filmstrip underneath. The author
picked **A**, then asked to **remove the header** and keep just the slides.

- **Syntax:** ```` ```slides [title] ````. Slides are separated by a `---`
  line.
  - A `# ` line is the big statement; the other lines are the smaller text
    under it.
  - A slide with no `#` line shows all of its lines big.
  - Inline markdown works (bold, `code`, `:icons:`).
  - The title is optional and is used only as the deck's `aria-label`.
- **Render** (`renderSlides`, synchronous): a dark 16:10 stage (max 440 px tall)
  where only the `.is-on` slide is visible, with a 0.25 s fade (disabled under
  reduced motion). It has prev/next arrow buttons, dots (the active one is a
  pill in `--accent`), and a **corner Present button** that appears only on
  hover or focus.
- **Present:** adds `.is-presenting`, which makes the deck `position: fixed;
  inset: 0` at `z-index` 300. While presenting, the type is larger, clicking the
  stage or pressing Space advances, and Esc (or the corner button) leaves.
- **Interaction:** `installSlides()` adds two delegated listeners in the
  capture phase, like `installSectionToggle`:
  - A **click** listener handles prev, next, the dots and Present, and stops
    propagation for any click inside a deck, so a deck never triggers a
    surface's click-to-edit. Links inside a slide still navigate.
  - A **keydown** listener handles ← →, PageUp/PageDown, Space while
    presenting, and Esc, but only while a deck has focus (the deck has
    `tabindex="0"`).
  - The state lives on the DOM (`data-i`, `data-n`), so a re-render (edit →
    preview) starts the deck back at slide 1.
- **Slash command:** "Slides" (Charts & visuals) inserts a three-slide starter.
  There's also a FormattingHelp row.

## 3. Fixes from daily use

- **Planner:** the "Today" pill in today's column header was removed. It pushed
  the header's last badge outside the column, and the accent day name plus the
  ring already mark today.
- **⌘\\ shows and hides the sidebar.** It is in `handleKeydown` in
  `routes/+page.svelte`, the HelpModal, and the show/hide button tooltips. (The
  Sprint 65 shortcut trim had removed the old ⌘\\.)
- **Week badge:** `app.weekOpenCount` is the number of not-done tasks in this
  week's Mon–Fri lists. Backlog tasks are excluded.
  - `refreshWeekBadge()` computes it with `get_week`. It runs from `init` and
    from `refreshLists`, which every task change already calls.
  - The count is shown in two places:
    - **macOS Dock icon:** an `$effect` in `+page.svelte` calls
      `getCurrentWindow().setBadgeCount(n || undefined)`. This needed a new
      capability, `core:window:allow-set-badge-count`, in
      `capabilities/default.json`, which only loads after a full restart of
      `pnpm tauri dev`. Errors go to the console as `[dock badge] …`.
    - **Sidebar logo:** an accent counter on the logo's corner (`99+` cap). It
      gets a halo in `--sidebar-bg`, a tooltip "N open tasks this week", and the
      count is added to the logo's aria-label.
  - **Gotcha (found while testing):** in dev the Dock badge appears on the dev
    process's own Dock icon, not on the pinned installed Alexandria.app. The
    installed app only gets it after `pnpm tauri build`.
- **Docs:** CLAUDE.md's shortcut table was stale (it still listed the pre-Sprint
  65 view shortcuts). It was replaced with the real set: ⌘1 Home, ⌘2 New…,
  ⌘3 Mirror, ⌘4 Activity, ⌘5 Passwords, ⌘6 Focus, ⌘7 Split, ⌘8 random theme,
  ⌘9 Dashboard, ⌘0 Planner, ⌘\\ sidebar, ⌘K palette. Sprint 78's note that
  "⌘2/⌘5 open the Library pre-filtered" was wrong: those keys now open New… and
  Passwords.

## Verification

`svelte-check` (0/0), `pnpm build` and `cargo check` pass. The author has
already seen the blueprint card, the slides and the sidebar badge working in
the live app.

## Deferred

- Remember the current slide across re-renders.
- Blueprint cards and slides inside blueprint canvas cards (that needs
  hydration there).
- A size measure for notes in the Library, and the engineering notebook
  (carried over).
