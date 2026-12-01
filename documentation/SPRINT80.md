# Sprint 80: The Atlas, a hexagon map of what you know

## Why

The Library lists things and the Mirror draws them automatically. Neither lets
you *arrange* your knowledge. The author wanted the visual heart of Alexandria:
a place to see every note, blueprint and board at once, and to build an
infographic out of them by hand.

It took four rounds of mockups and a working HTML prototype to get here:

1. **A node canvas** (regions, focus, a tour). Rejected: "that's not the idea".
2. **Isometric knowledge layers.** The author loved the scrollytelling
   infographic feel, but the structure was weird.
3. **Hexagons, inspired by "The Pattern of My Life".** Chosen. One hexagon is
   one entity, colour means a group, and headers and short notes turn the map
   into an infographic.
4. **The HTML prototype**, iterated three times. The panel moved to the right,
   icons came off the hexagons, the gaps got tighter, and the effects were cut
   down to one: a **shimmer** in a single highlight colour.

This also revisits the original "Alexandria" map (removed in Sprint 40). That
one failed because every node needed hand placement on a free canvas. A
snapping honeycomb with docking slots makes hand placement quick instead of a
chore.

## Scope

- **In:** notes, blueprints and boards. Tasks and lists are left out because the
  author calls them ephemeral.
- **One map** for everything, with infinite vertical scroll and zoom.

## Data (migration `0035_atlas.sql`, additive)

- **`atlas_cells`:** `(kind, entity_id)` is the primary key, plus `col`, `row`,
  `group_id`, and a `highlighted` flag.
  - A `UNIQUE (col, row)` index keeps one entity per cell.
  - It can't have a foreign key to the entity because it points at three
    tables. Instead, `get_atlas` deletes orphaned cells, and the
    note, blueprint and board delete paths remove their cell.
- **`atlas_groups`:** `id`, `name`, `color`, `position`. Seeded with one group,
  "Ideas".
- **`atlas_texts`:** headers (`h1` / `h2`) and short notes (`note`), at free
  world coordinates `x`, `y`.
- **`atlas_meta`:** a single row with the highlight colour (`accent` follows the
  theme) and the active group.
- **Unplaced entities are not stored.** To place = the store's entities minus
  the placed ones.

## Backend (`commands/atlas.rs`)

- `get_atlas` returns cells, groups, texts and meta in one call, after deleting
  orphaned cells.
- `save_atlas_cells([...])` is a batch upsert in one transaction.
  - Rows being moved are first parked at temporary coordinates, so a swap or a
    whole-cluster move never trips the unique index.
  - A real collision with a cell outside the batch fails the transaction.
- `remove_atlas_cell`; create, update and delete for groups and texts;
  `set_atlas_meta`.

## Frontend

- **`$lib/atlas/hexgrid.ts`:** pure geometry, typed from the prototype.
  - Pointy-top hexagons with odd rows shifted right.
  - `center`, `cellAt`, `neighbours`, and cube conversions.
  - Dock slots, the magnet, `freeNear`, cluster targets.
- **`AtlasView.svelte`:** the canvas. SVG for the hexagons, an HTML layer for
  the texts, a camera of translate + scale, and pointer events for every drag.
  Built-in drag-and-drop is unreliable in WKWebView.
- **`AtlasPanel.svelte`:** the right-hand panel.
  - **Reading:** the title of whatever the pointer is over.
  - **Highlights**, with the colour choice.
  - **Colour groups:** counts, rename, palette, the active group, and a
    spotlight on hover.
  - **To place**, with a filter.
  - The panel collapses. It starts collapsed on every visit (see the later
    round below).
- **Fitting into the shell:** there's no second toolbar. The Atlas tools float
  in a pill at the canvas's top-left, and the TopNav row keeps back, the section
  label and ⌘K.
  - The entry point is an **Atlas** pill next to Home and Library, plus the
    command palette. There's no shortcut because ⌘1 to ⌘0 are all taken.
  - Open goes through the usual navigation, so back returns to the Atlas.
- **First open:** an empty map with everything in To place, plus **Arrange for
  me**, which lays each kind out as its own band with its own group.
- **Experience:**
  - An entrance animation: hexagons pop in row by row and headers rise.
  - A **Tour** that flew section by section, one stop per header. Removed in
    a later round (below): the author found it unnecessary.
  - A group spotlight.
  - A bounce and a ripple when something docks.
  - Shimmer on highlighted hexagons.
  - All of it respects reduced motion.
- **Header font:** Archivo, bundled offline (`static/fonts/archivo-latin.woff2`)
  next to Oswald.

## Follow-ups after the first build

- **Resize headers and short notes from a corner.** A selected text shows a
  small accent grip at its bottom-right. Dragging it scales the font (8 to
  400 px at 100% zoom), and the box width scales with it, so a header wraps the
  same way, only bigger. The preview is live; the size is saved on pointerup.
  - Migration **`0036_atlas_text_size.sql`** adds a nullable `atlas_texts.size`
    (NULL = the kind's default: h1 68, h2 26, note 18). It's a separate file
    because `0035` was possibly already applied to the author's DB, and an
    applied migration can't change (sqlx checksums it).
  - `update_atlas_text` takes `size` and rejects values outside 4 to 600.
  - The old Bigger / Smaller button was removed; the grip replaces it.
  - Known limit: the grip is sized in map units, so it gets small when zoomed
    far out.
- **Delete key.** Delete or Backspace with a hexagon selected takes it off the
  map, back to To place. The entity itself is never deleted. With a text
  selected, it deletes the text. The keys are ignored while typing.

## Later rounds from daily use

- **Multiple selection, as in Blueprints.** Shift + click adds or removes a
  hexagon, header or short note; Shift + drag on empty space draws a selection
  box (adds to what's selected); ⌘A selects everything; Esc or a plain click on
  empty space clears it.
  - Dragging any selected item moves the whole selection. Hexagons keep their
    shape and snap (`shiftCluster`); headers and notes move by the same
    *snapped* offset, so they stay aligned with the hexagons. A red dashed
    preview means something is in the way, and nothing moves.
  - A selection bar (top centre) for 2+ items: Highlight all, move all into a
    group, Take off map (also the Delete key: hexagons go back to To place,
    texts are deleted), and clear.
  - State: `multi: Set<string>` (hex keys + `t:<id>` for texts) used only for
    2+ items; a single item stays in `selectedKey` / `selectedText`, so the
    popover and the resize grip keep working. An `$effect` clears `multi`
    whenever a single selection is made elsewhere.
  - **Shift used to mean "drag the whole cluster".** It now means selecting,
    so the popover gained **Select its cluster (N)** instead.
  - Holding Shift shows the pointing-finger cursor over the whole map.
- **The sidebar hides itself** while the Atlas is open and comes back on the
  way out if it was showing. Later generalised to the Ledger and the Mirror
  (Sprint 81).
- **A floating Reading card** shows the hovered (or selected) item's name,
  kind and group while the panel is collapsed. The panel now **starts
  collapsed** on every visit (its old localStorage memory was removed).
- **The Reading section has a fixed height**, and titles stop at three lines.
  Long titles used to make the sticky section grow and cover the panel.
- **The hexagon popup no longer opens by itself.** Placing, moving or swapping a
  hexagon used to select it, which opened the popup and got in the way. Now
  only a plain click opens it, and starting a drag closes it.
- **Headers stay on one line.** h1 / h2 use `white-space: pre` with no width,
  so they never wrap on their own; Shift + Enter breaks a line by hand. Short
  notes still wrap.
- **Find on map replaced the Tour.** A search box in the tools pill (⌘F)
  matches hexagon titles and header / note text. Matches stay bright and the
  rest dims; after a short pause it flies to the first match, Enter / Shift +
  Enter steps through them ("2 of 5"), Esc clears. The current match gets an
  accent outline and its name shows in Reading or the floating card.

## Also in this sprint: the selfie viewer

With 70+ camera check-ins, the lightbox's thumbnail strip wrapped into many
rows of animated GIFs. `CheckinLightbox.svelte` now shows one row of 20 that
follows the current selfie (centred, stopping at the ends), with ‹ › buttons,
← → / Home / End, and a caption with the selfie's date and "12 of 72". The
lightbox is shared, so the Planner, daily lists and Focus mode get it too.

## Also in this sprint: a ⌘W guard

⌘W sits next to ⌘E (edit), and a slip closed the whole window. Now the close
request is intercepted (`onCloseRequested` + `preventDefault` in
`+page.svelte`) and `CloseConfirm.svelte` asks first. Enter or Esc keep the
window; "Close window" calls `getCurrentWindow().destroy()` (new capability
`core:window:allow-destroy`). A second ⌘W while the dialog is open closes.

## Also in this sprint: listening in the Mirror

Voice orbs used to open the list a note was recorded on, so hearing one meant
leaving the Mirror. And almost every day has a selfie (camera check-in) that
the Mirror never showed. Both now live inside the Mirror (`MirrorView.svelte`
only, no backend change):

- **Click a voice orb to play it in place**; click again to pause. The orb
  shows a pause/play glyph and its ring fills clockwise with progress.
  Unheard notes breathe, like `VoiceOrb` in the daily list, and playing one
  marks it heard (`markVoiceNotePlayed`).
- **A now-playing bar** at the bottom: play/pause, list title + date, a
  click-to-seek progress bar, the time, **Open list →** (the old click action)
  and ✕. One note at a time; leaving the Mirror stops it.
- **Hover a day's bar to see its selfie** at the top of the tooltip (the newest
  check-in for that list from `app.checkins`). Days without one show the usual
  tooltip.
- The Mirror keeps its own `Audio` instead of reusing `VoiceOrb`'s playback,
  since it draws on a canvas. Mirror and a list's orbs are never on screen
  together, except in split view, where both could play at once.

## Decisions and tradeoffs

- **SVG the size of the viewport, camera as a `<g>` transform.** A giant SVG
  scaled by CSS made WebKit composite one huge layer. Texts are a separate HTML
  layer with the same transform, since they need editing.
- **Pointer capture only once a drag goes live.** Capturing on pointerdown
  swallowed clicks and double-clicks.
- **Archived entities keep their cell.** They're hidden, but `occ` still holds
  their spot, so the unique index never fires on restore, and a move refuses to
  swap with a hidden cell.
- **Optimistic store updates.** Each atlas action mutates `app.atlas` first;
  on error it flashes and reloads from the backend.
- **No shortcut.** ⌘1 to ⌘0 are taken; the Atlas pill and ⌘K reach it.

## Verification

`svelte-check` 0/0, `pnpm build` clean, `cargo test` 99 passed (5 atlas
tests: seeds; place / swap / cluster move; atomic collision; orphans and group
detach; texts including size).

## Needs a live check by the author

- Trackpad pinch-zoom (ctrl+wheel in WKWebView).
- How dragging and docking feel.
- Shimmer performance with many highlights.
- The resize grip and the Delete key.
- Atlas: Shift selection and group moves, Find on map (⌘F), the floating name
  card, the one-line headers.
- The selfie strip on a narrow window (20 thumbnails are about 800 px wide).
- Mirror: voice playback, the selfie GIF animating in the tooltip, and the
  tooltip fitting when hovering a bar near the top.
- Migrations `0035` and `0036` on the real DB. Quit the installed app first,
  then rebuild it with `pnpm tauri build`.
