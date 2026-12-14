# Sprint 85: Editable diagrams inside notes (+ quick add, image viewer)

Three things this sprint: editable ```` ```diagram ```` blocks in notes (the
main feature), a quick-add field for today's tasks in the sidebar, and a
full-size viewer for images in markdown. No migration, no backend change.

## Why

Blueprints is the diagram engine and stays the home for big project diagrams.
Notes kept wanting *small* diagrams: a request flow, three boxes and two
arrows. The ```` ```blueprint ```` text block (an arrow DSL, auto-laid-out,
read-only) covered that badly: you couldn't move a box or draw a connection.

So notes get the Blueprint canvas in small: a ```` ```diagram ```` block you
edit in place with the same cards, frames and connections. The idea came from
Glooming, where a markdown block holds the diagram as JSON.

## Decisions

- **The diagram lives in the note, as JSON in the fence.** Copying a note copies
  its diagrams; deleting it deletes them; no table, no migration, no orphans. A
  hidden Blueprint entity was considered and rejected (it would live outside the
  note and blur "big project" vs "note diagram").
- **One node / edge per line** (`serializeDiagram`), numeric local ids, fixed key
  order, so the note's text stays readable and diffs stay small.
- **Don't touch BlueprintEditor** (the flagship). `DiagramCanvas.svelte` is a
  small, separate copy that keeps its own state. It reuses only the node
  components through their data callbacks: `BlueprintCardNode` gained optional
  `onUpdate` / `onResize` / `onColor` (absent → the Blueprint store, as before);
  `BlueprintFrameNode` and `MapTextNode` were already callback-driven.
- **The ```` ```blueprint ```` text block was removed** (the author had nothing
  important in it). Its renderer and CSS are gone; an old block now renders as
  a plain code block. `{{blueprint N}}` preview cards are unaffected.

## How it works

**Format** (`$lib/diagram.ts`):

```
{"height": 360,
"nodes": [
  {"id":1,"kind":"card","x":0,"y":0,"w":240,"title":"Client","color":"blue"},
  {"id":2,"kind":"frame","x":-40,"y":-60,"w":420,"h":300,"text":"Backend"},
  {"id":3,"kind":"text","x":0,"y":200,"w":220,"h":90,"text":"A note"}
],
"edges": [
  {"from":1,"to":4,"fh":"r","th":"l","label":"HTTP"}
]}
```

An empty fence is an empty diagram ("＋ Start drawing"). Invalid JSON shows an
error in place of the diagram; the block's text can still be fixed with the
per-block pencil.

**Reading view.** `renderDiagram` (from the fence rule, synchronous) places the
cards, text and frames as HTML at their saved positions, in a dot-grid body of
the saved height. `hydrateDiagramBlocks` (MarkdownEditor's hydrate effect +
MutationObserver, one shared ResizeObserver) measures them, draws the edges as
bezier curves with labels, and scales the scene to fit (never above 100 %).

**Editing.** Edit (or the expand icon, for full screen) mounts `DiagramBlock`
over the block, outside `{@html}` so a re-render can't wipe it. The editor:

- **＋ Card / ＋ Text / ＋ Frame** add at the centre of the view;
- drag from a card's edge to connect (cards only, no duplicates);
- click a line to label or delete it; Backspace / Delete removes a selection;
- a grip at the bottom changes the height (200–1200 px);
- plain scroll moves the note; ⌘ + scroll or a pinch zooms (in full screen,
  plain scroll zooms too);
- **Done**, Esc or a click outside leaves (in full screen, Esc or a click on the
  dimmed backdrop goes back into the note).

**Full screen is a centred window, not the whole screen** (at most 1100 × 720,
24 px margin): these diagrams are meant to be small; big ones belong in
Blueprints. While expanded, the editor is moved to `<body>` (a `lift` action
with a comment placeholder) and moved back on return. Inside the note's scroll
column it sat under the app toolbar, whose stacking context won, so its top
bar was cut off. Being on `<body>` also escapes the task window's backdrop blur.

Every gesture (drag end, connect, delete, an edit, a resize) rewrites the
fence's lines (`replaceLinesInSource`) and saves. Like the timeline's in-place
edits, the preview isn't rebuilt while editing (`dgSource` holds the latest
source, the value→draft sync is paused); it re-renders once on Done.

Edit buttons show only where the note can be edited (`[data-md-sections=
"persist"]`). Read-only surfaces (split view, blueprint cards) show the static
diagram.

Slash command "Diagram (editable)" (id `nodediagram`) inserts an empty block;
FormattingHelp documents it. The mermaid command is now labelled "Mermaid
diagram". The first version reused the id `diagram`, already taken by mermaid,
and the duplicate key broke the slash menu's keyed `{#each}`, so the menu
stopped showing. Slash command ids must stay unique.

## Sidebar quick add for today

A slim field under the Today / Week buttons ("＋ Add a task for today…") adds
to today's list from any view. It is `TaskQuickAdd` with a new `compact` prop
(slim field, no hint line, full-width suggestions), so `#tag` / `@project` and
their suggestions work. `app.quickAddToday(raw)`:

- creates today's list if there isn't one. Typing a task is an explicit action,
  the same rule as the planner's add; the camera check-in runs as for a new list;
- appends the task to every open copy of today (list view, Home Today card,
  Focus) and reloads the planner if it's open;
- flashes "Added to today" (or "Created today's list…").

The field has a solid background on every theme (white, or #0b0d10 on Ripple /
Bauhaus night).

## Image viewer

Every markdown image gets a corner expand button (hover). The image renderer in
`markdownit.ts` wraps each `<img>` in `.md-imgbox`; a capture-phase delegated
click (`installImageZoom`, so it never trips click-to-edit) dispatches a
`md-image-zoom` window event. `ImageViewer.svelte` (mounted once in
`+page.svelte`) shows it:

- opens fitted (never above 100 %);
- wheel / pinch zooms at the cursor (10–800 %), drag pans;
- double-click toggles Fit / 100 %; −, +, Fit and 100 % buttons (keys `-` `+`
  `0` `1`);
- Esc, ✕ or a click on the backdrop closes; the image's alt text shows as a
  caption.

## Checks

svelte-check (0 errors, 0 warnings) and `pnpm build` pass. The author checked
the diagram editor and full-screen window live. Still worth a live look:

- edit → drag / connect / label / delete → Done, and the saved JSON;
- full screen, the height grip, ⌘-scroll and pinch zoom;
- the reading view's edges and fit, light and dark;
- the sidebar quick add when today has no list yet;
- the image viewer's pinch zoom, and images inline in a sentence (the wrapper
  may shift their alignment).

## Deferred

- "Promote to blueprint" (turn a note diagram into a Blueprint entity).
- Pasted images, comments and titles as node kinds; undo.
- Copy the diagram as an image.
