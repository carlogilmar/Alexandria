# Sprint 86: New Blueprint elements, one Add menu, and safe migrations

Blueprints is the daily driver. This sprint adds the six elements the author
picked from the Node Lab mockup, reorganises the toolbar around one Add menu
(picked from a menu mockup, option B), and, before any of that, makes sure a
database update can never again wipe the connections.

## Plan (written before coding)

### 0. Safeguards first

Migration `0019` (Sprint 24) rebuilt `blueprint_nodes` with copy → `DROP TABLE`
→ rename. With foreign keys on, the DROP ran an implicit DELETE that cascaded
to `blueprint_edges`, so every connection was lost and the author reconnected
everything by hand.

- **Additive columns only.** Every new field is an `ALTER TABLE … ADD COLUMN`.
  New element types are cards with an extra column, not new `kind` values
  (widening the `kind` CHECK would need a table rebuild).
- **A migration test** seeds nodes and edges right after `0019` and runs every
  later migration's SQL, then checks the connections are all still there. A
  future rebuild that cascades fails the test.
- **A backup before migrating.** At startup, when the DB already exists and
  has migrations still to apply, a copy is written next to it with
  `VACUUM INTO` (`todos.db.backup-YYYYMMDD-HHMMSS`; the newest three kept).

### 1. One Add menu (option B)

The top-right bar becomes **Add ▾ | Import**. The Add menu:

- **Diagram:** Card, the three shapes (Decision, Database, Queue), Icon,
  Linked item…, Checklist;
- **Layout:** Frame, Header, Text, Comment;
- a tip: double-click the canvas to add right there.

**Double-click** on empty canvas opens the same menu at the cursor; what you
pick lands on that spot. xyflow's zoom-on-double-click is turned off (pinch
and the + / − controls still zoom).

### 2. The six elements

| Element | Stored as | Notes |
|---|---|---|
| Shapes | card + `shape` (`decision` · `database` · `queue`) | connect like cards, colour + name editable |
| Icon | card + `icon` (an emoji, or `c:<concept>`; `''` = not picked yet) | the user picks the icon and types the name; Emoji tab opens the macOS emoji picker |
| Linked item | card + `ref_kind` / `ref_id` (`note` · `board` · `blueprint` · `task`) | shows the item's live name, opens it |
| Checklist | a plain card whose description is a task list | checkboxes tick in place, progress bar |
| Step numbers | edge `step` (integer) | a numbered badge; Presenter walks them in order |
| Connection styles | edge `style` (NULL = animated, `solid`, `dotted`, `both`, `plain`) | set from the connection popover |

Clicking a connection opens a popover: label, style, step (− / + / next free /
remove) and delete (asks first).
