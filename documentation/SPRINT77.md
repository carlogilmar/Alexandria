# Sprint 77 — Voice orb, planner media, sidebar clarity, and a cleanup

A grab-bag sprint driven by day-to-day use. It has five threads: media on the
planner board, a custom voice-note visualization, a clearer sidebar, a
release-build fix, and the removal of two experiments that weren't being used.

## 1. Planner: picture of the day + voice notes

The Week Planner board (Sprint 76) now shows each day's media, so you don't have
to open that day's list.

- **Picture of the day**: a day with a camera check-in shows a small thumbnail
  in its column header. Clicking it opens `CheckinLightbox` for that day's
  check-ins. **Today's** column also has a camera button. New store action
  `captureDayCheckin(date)` creates the day's list if needed (`createList` is
  idempotent per date), then calls `captureListCheckin`, then reloads the week
  and the lists.
- **Voice notes**: playback only, by request (recording stays in the day's
  list). A mic button plays the day's newest note and shows a count badge when
  there are several. It turns into an accent stop button while playing. A single
  shared `Audio` element is used.

## 2. The voice orb

The plain `<audio controls>` rows in the daily list were replaced with a custom
visualization. Four directions were mocked up first: a memo card, the orb, a
waveform strip, and the current layout. The **orb** was chosen.

- **`VoiceOrb.svelte`** (new): a round accent play button ringed by the note's
  **waveform** drawn as radial rays. The ring fills clockwise with the accent as
  the note plays. It has four sizes (`xl`/`lg`/`md`/`sm`) and an optional label
  (`left`/`right`/`below`, optionally clickable). A module-level `active` handle
  makes sure only one note plays at a time across every orb.
- **Unheard notes breathe**: the button pulses with the accent until the note's
  first play, and the pulse respects reduced motion. This needed a new field:
  - migration `0032_voice_note_played.sql` adds `voice_notes.played_at`;
  - the command `mark_voice_note_played(id)` sets the time with
    `COALESCE(played_at, datetime('now'))`, so only the first play is recorded
    (1 test: `mark_played_stamps_once`);
  - the store action `markVoiceNotePlayed` skips notes that were already played.
- **`$lib/voicewave.ts`** (new): `loadPeaks(src, n)` decodes the file with Web
  Audio `decodeAudioData`, splits it into `n` peaks, and normalizes them with
  `0.12 + 0.88·√(v/max)` so quiet speech still reads. Results are cached per
  file and bucket count. Nothing is stored in the database; peaks are recomputed
  once per session. `fallbackPeaks(seed, n)` draws a deterministic placeholder
  until the real peaks arrive.
- **Placement**: in the header the orb crowded the date title, so it moved to its
  **own centered row** below the header. It uses the `xl` size (128px) with the
  label underneath. The label ("New voice note" or "Voice note", with a ▾ count)
  toggles a list of all the day's notes, each with a small `sm` orb, its time,
  its duration, a "new" tag and a delete button.
- The icon is a **play triangle**, nudged so it looks centered in the circle.

## 3. Sidebar clarity

- **Backlog button removed**: the backlog now lives in the planner's first
  column.
- **Today vs Week**: the two buttons looked alike and were confusing. Each is now
  an icon plus one word, with a different color: **Today** has a date-tile icon
  showing today's number (blue), and **Week** has a five-bar glyph (teal). Count
  badges and subtitles were tried and removed as too much text.
- **Hub vs Add**: the Hub got an open-book icon. Add became a dashed-outline
  **"New…"** button with an accent "+", so it reads as an action, not a
  destination.

## 4. Release build fix

`pnpm tauri build` was failing with `rustc … (signal: 9, SIGKILL)`. macOS was
killing the compiler for running out of memory. The template's `crate-type =
["staticlib", "cdylib", "rlib"]` built and linked the whole crate three times at
opt-level 3, but `staticlib` and `cdylib` are only needed for iOS and Android.
`src-tauri/Cargo.toml` now uses `crate-type = ["rlib"]`, with a comment. Add the
other two back only if a mobile target is ever added.

## 5. Cleanup: Flash Deck and the Kandinsky grid removed

Two experiments the author wasn't using were retired.

### Flash Deck (Sprint 20): removed across the whole stack

- **Database**: migration `0033_drop_flashcards.sql` drops `flashcards`,
  `flashcard_categories` and their indexes, and deletes `pin_order` rows with
  `kind = 'flashcard'`. **Card data is intentionally discarded.** Migration
  `0016` is kept so sqlx's checksums of applied migrations still match.
- **Backend**: `commands/flashcards.rs` (16 commands), the `Flashcard` and
  `FlashcardCategory` models, and their handler registrations are deleted.
- **Frontend**:
  - Deleted `FlashDeckView`, `FlashCard`, `FlashCardPanel`, `FlashStudyView` and
    `$lib/cardArt.ts`. `$lib/cardColors.ts` stays because boards, blueprints and
    storyboards use it.
  - Removed the `flashdeck` view and the whole flashcard slice from the store and
    `ipc.ts`.
  - Removed the `flashcard` kind from the TopNav, Library (chip and rows),
    sidebar pins, AddEntityModal, CommandPalette, EntityLinkPicker, the
    markdown `links` and `cards` blocks (`LINK_KIND`/`LINK_ICONS`/
    `CARD_ENTITY`), Welcome and FormattingHelp.
- **Old links**: MarkdownEditor still recognizes `flashcard:N` links, but now
  only shows the message "Flash cards were removed" instead of an error screen.

### Activity: the Kandinsky weekly grid removed

The weekly grid predated the removal of articles and workflows and had become
stale. The author prefers the **selfies as the whole Activity view**.

- `ActivityView.svelte` is now only the camera check-in gallery: the opt-in
  toggle, the grid of GIFs, download, delete and the lightbox. The Grid/Check-ins
  tabs, the range picker and the hover footer are gone.
- Backend: `get_weekly_activity` / `weekly_activity` and the `WeeklyActivity`
  model are deleted. Store: `weeklyActivity`, `activityLoading` and
  `refreshWeeklyActivity` are deleted, and `openActivity` now refreshes the
  check-ins. `get_activity_stats` (the Home and Focus heatmaps) is untouched.
- The TopNav Activity icon is now a camera, and the palette and HelpModal labels
  read "camera check-ins". ⌘4 is unchanged.

## Verification

`cargo check`, 98 `cargo test --lib`, `svelte-check` (0/0) and `pnpm build` all
pass. The following need a live check by the author:
- the orb's playback and waveform decode in WKWebView;
- the planner thumbnail and camera button;
- that migrations 0032 and 0033 apply to the real database.

## Operational notes (found while testing)

- **The installed app and `pnpm tauri dev` share the same database**
  (`com.alertmedia.bigpicture/todos.db`). Quit the installed app before running
  dev mode while a migration is pending. After dev mode applies a new migration,
  the older installed build refuses to start, because sqlx finds an applied
  migration it doesn't know. Rebuild the installed app with `pnpm tauri build`.
- **`failed to run command cargo metadata`** from `pnpm tauri dev`: Tauri hides
  the real error. Run `cd src-tauri && cargo metadata --format-version 1 >
  /dev/null` to see it. A full `cargo metadata` needs every platform's crate
  sources (Windows and Linux included), so the first run downloads around 200
  crates. A corporate VPN can block or interfere with crates.io: turn it off for
  the download, or point cargo's `[http] cainfo` at the company root certificate.

## Deferred

- Engineering notebook: a chronological and per-tag stream of task notes, plus
  "promote to note" (discussed; mockup next).
- An orb on Home's Today card.
- Waveform peaks stored in the database instead of recomputed each session.
