# Sprint 82: Note banners and a quieter toolbar ("Go to")

## Why

Every note opened the same way: a small title and grey metadata. Nothing
gave a note its own face, and long sessions of note reading all looked alike.
Separately, the toolbar row had grown into a pill of nine round, unlabelled
icons (Back, three tinted, four grey, theme, colour) plus Search and Split,
with the section shown as faint grey text: you had to remember which icon was
which, and everything crowded the right side.

Both were mocked up first on a Design canvas: the banner as four patterns,
then with the note's info inside it and one pattern picked per note; then the
real window (simple sidebar + toolbar) with today's toolbar and three
redesigns. The author picked **C, "quiet + Go to"**.

## Note banners

- A 208 px banner at the top of every note (`NoteBanner.svelte`), drawn in the
  theme accent (`currentColor` = `var(--accent)`), on an accent tint of the page
  colour, light and dark.
- **Four patterns** (`$lib/banner.ts`, pure): **Waves** (lines drifting
  sideways, each a wavelength longer than the banner so the loop is seamless),
  **Dot field** (a ripple from a seeded point, delay by distance), **Honeycomb**
  (an echo of the Atlas: brighter around a spot, ~12% of cells glow in turn),
  **Contours** (irregular topographic rings turning slowly, alternate
  directions). All animation is CSS keyframes; reduced motion stops it.
- **Random on every open:** a seed's `% 4` picks the pattern and the rest of
  the seed lays it out. `NoteView` keys the banner on the note id and
  `NoteBanner` draws `randomSeed()` once per mount, so opening a note (again)
  gives a fresh one. A stable per-note version existed first (`seedFromId`
  plus a **Shuffle** button saving the choice in localStorage); the author
  dropped Shuffle and asked for plain randomness. `seedFromId` is kept for if
  a stable banner is ever wanted again.
- **The note's info moved into the banner:** the title (32 px bold, click to
  rename), "Note · date", and the id chip sit bottom-left over a fade in the
  page colour, so they read over any pattern. Pin (amber when pinned) and
  Delete are frosted buttons top-right (`actions` snippet; `.act` style).

## The toolbar: quiet + Go to

`routes/+page.svelte`'s toolbar row (now 48 px, still the window drag region):

- **Left:** the show-sidebar button (when hidden), **Back** (when
  `app.canGoBack`; it used to hide inside the icon pill), then a **breadcrumb**:
  an accent icon tile, the section, and the open item's name (`crumbs`
  derived: Notes / Blueprints / Boards / Lists, with the note, blueprint,
  board or list title). Notes, Blueprints and Boards link back to the Library
  pre-filtered. Other views show just their name.
- **Right:** a wider **Search ⌘K** field (opens the palette) and an accent **Go
  to** button.
- **`GoToMenu.svelte`** (replaced `TopNav.svelte`, now deleted): seven
  destinations in two columns, each with an icon tile, a label, a one-line
  description and its shortcut: Home, Library, The Atlas, The Mirror, The
  Ledger, Activity, Passwords. (The Week planner was there briefly; it's left
  out because the sidebar's Week button already opens it.)
  The current one is highlighted. Its foot holds Split view, Light / Dark /
  System, and Colour, which opens the sidebar-tint list inside the menu (with
  "Surprise me"). Esc or an outside click closes it.
- The Split button left the toolbar (it's in the menu; ⌘7 still works). The
  old theme toggle and tint popover moved into the menu foot.

## Verification

`svelte-check` 0/0, `pnpm build` clean. `bannerFor` run against 400 seeds:
the four patterns come out in near-equal shares. No backend change, no
migration.

## Needs a live check by the author

- The banner's text fade in light and dark, over each pattern.
- Animation smoothness (Dot field animates ~960 dots).
- The toolbar still drags the window; the Go to menu opens and closes cleanly.
