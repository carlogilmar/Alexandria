import { confirm } from "@tauri-apps/plugin-dialog";
import { theme } from "$lib/stores/theme.svelte";
import { captureCheckinGif, checkinStamp } from "$lib/checkin";
import { startVoiceRecording, type VoiceRecorder } from "$lib/voicenote";
import {
  listToday,
  listAll,
  listById,
  listBacklog,
  listBacklogPending,
  listTodos,
  createList,
  moveTodo,
  renameList as renameListIpc,
  archiveList,
  restoreList,
  setListPinned,
  getTodo,
  createTodo,
  toggleTodo,
  setTodoStatus,
  setTodoWorkSeconds,
  updateTodo,
  deleteTodo,
  reorderTodos,
  searchTodos,
  getStats,
  getDailyStats,
  getActivityStats,
  getMirror,
  getPinOrder,
  setPinOrder,
  type MirrorData,
  vaultStatus,
  vaultSetup,
  vaultUnlock,
  vaultLock,
  listSecrets,
  addSecret as addSecretIpc,
  updateSecret as updateSecretIpc,
  revealSecret as revealSecretIpc,
  deleteSecret as deleteSecretIpc,
  type SecretMeta,
  saveImageBytes,
  addCheckin as addCheckinIpc,
  listCheckins,
  deleteCheckin as deleteCheckinIpc,
  type Checkin,
  addVoiceNote as addVoiceNoteIpc,
  listVoiceNotes,
  deleteVoiceNote as deleteVoiceNoteIpc,
  markVoiceNotePlayed as markVoiceNotePlayedIpc,
  type VoiceNote,
  tagsForTodo,
  listTodoTags,
  getLedger,
  getWeek,
  listHubPages,
  createHubPage,
  updateHubPage,
  deleteHubPage,
  reorderHubPages,
  getHubMeta,
  updateHubMeta,
  listTags,
  addTagToTodo,
  removeTagFromTodo,
  listAllTodos,
  listNotes,
  listNotesForDate,
  noteById,
  createNote as createNoteIpc,
  renameNote as renameNoteIpc,
  updateNoteBody,
  deleteNote as deleteNoteIpc,
  setNotePinned,
  setNoteArchived,
  listBlueprints,
  createBlueprint as createBlueprintIpc,
  renameBlueprint as renameBlueprintIpc,
  setBlueprintPinned as setBlueprintPinnedIpc,
  setBlueprintArchived as setBlueprintArchivedIpc,
  deleteBlueprint as deleteBlueprintIpc,
  getBlueprint,
  addBlueprintCard as addBlueprintCardIpc,
  addBlueprintImageCard as addBlueprintImageCardIpc,
  addBlueprintFrame as addBlueprintFrameIpc,
  addBlueprintDecorative as addBlueprintDecorativeIpc,
  updateBlueprintCard as updateBlueprintCardIpc,
  setBlueprintCardColor as setBlueprintCardColorIpc,
  updateBlueprintNodeContent as updateBlueprintNodeContentIpc,
  moveBlueprintNode as moveBlueprintNodeIpc,
  resizeBlueprintNode as resizeBlueprintNodeIpc,
  removeBlueprintNode as removeBlueprintNodeIpc,
  addBlueprintEdge as addBlueprintEdgeIpc,
  updateBlueprintEdgeLabel as updateBlueprintEdgeLabelIpc,
  removeBlueprintEdge as removeBlueprintEdgeIpc,
  addBlueprintCardVariant as addBlueprintCardVariantIpc,
  setBlueprintCardIcon as setBlueprintCardIconIpc,
  setBlueprintEdgeStyle as setBlueprintEdgeStyleIpc,
  setBlueprintEdgeStep as setBlueprintEdgeStepIpc,
  getIndexDoc,
  updateIndexDoc,
  listFeedbackBoards,
  createFeedbackBoard as createFeedbackBoardIpc,
  renameFeedbackBoard as renameFeedbackBoardIpc,
  setFeedbackBoardArchived as setFeedbackBoardArchivedIpc,
  setFeedbackBoardPinned as setFeedbackBoardPinnedIpc,
  deleteFeedbackBoard as deleteFeedbackBoardIpc,
  listFeedbackColumns,
  createFeedbackColumn as createFeedbackColumnIpc,
  renameFeedbackColumn as renameFeedbackColumnIpc,
  moveFeedbackColumn as moveFeedbackColumnIpc,
  deleteFeedbackColumn as deleteFeedbackColumnIpc,
  listFeedbackCards,
  createFeedbackCard as createFeedbackCardIpc,
  updateFeedbackCard as updateFeedbackCardIpc,
  setFeedbackCardColor as setFeedbackCardColorIpc,
  setFeedbackColumnColor as setFeedbackColumnColorIpc,
  setFeedbackColumnIcon as setFeedbackColumnIconIpc,
  setFeedbackColumnCollapsed as setFeedbackColumnCollapsedIpc,
  setFeedbackCardIcon as setFeedbackCardIconIpc,
  setFeedbackCardTags as setFeedbackCardTagsIpc,
  moveFeedbackCard as moveFeedbackCardIpc,
  deleteFeedbackCard as deleteFeedbackCardIpc,
  listFeedbackCardComments,
  addFeedbackCardComment as addFeedbackCardCommentIpc,
  deleteFeedbackCardComment as deleteFeedbackCardCommentIpc,
  type DayStats,
  type ActivityDay,
  type FeedbackBoardSummary,
  type FeedbackCardComment,
  type FeedbackCardSummary,
  type FeedbackColumn,
  type IndexDoc,
  type List,
  type ListSummary,
  type Blueprint,
  type BlueprintSummary,
  type BlueprintNode,
  type BlueprintEdge,
  type BlueprintCardInit,
  type BlueprintEdgeStyle,
  type Note,
  type NoteSummary,
  type Stats,
  type Tag,
  type Todo,
  type TodoStatus,
  type LedgerData,
  type WeekData,
  type HubPage,
  type HubMeta,
  type TodoHit,
  getAtlas,
  saveAtlasCells,
  removeAtlasCell,
  createAtlasGroup,
  updateAtlasGroup,
  deleteAtlasGroup,
  createAtlasText,
  updateAtlasText,
  deleteAtlasText,
  setAtlasMeta,
  type AtlasData,
  type AtlasCell,
  type AtlasKind,
  type AtlasText,
  type AtlasTextKind,
  listProjects,
  createProject as createProjectIpc,
  updateProject as updateProjectIpc,
  deleteProject as deleteProjectIpc,
  listProjectLinks,
  setItemProject,
  listTaskRows,
  type Project,
  type ProjectPatch,
  type ProjectItemKind,
  type TaskRow,
} from "$lib/ipc";
import { parseTaskInput, type ParsedTask } from "$lib/taskinput";

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function defaultListTitleForDate(dateIso: string): string {
  if (dateIso === todayIso()) return "ToDo's of today";
  const pretty = new Date(dateIso + "T00:00:00").toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  return `ToDo's of ${pretty}`;
}

// A returnable location for the back button. Entity views carry their id.
type NavLoc =
  | { view: "home" }
  | { view: "list"; id: number }
  | { view: "note"; id: number }
  | { view: "feedback-board"; id: number }
  | { view: "blueprint"; id: number }
  | { view: "project"; id: number }
  | {
      view:
        | "projects"
        | "index"
        | "mirror"
        | "feedback"
        | "activity"
        | "ledger"
        | "planner"
        | "hub"
        | "atlas"
        | "blueprints"
        | "passwords";
    };

class AppStore {
  view = $state<
    | "home"
    | "list"
    | "note"
    | "index"
    | "mirror"
    | "feedback"
    | "feedback-board"
    | "activity"
    | "ledger"
    | "planner"
    | "hub"
    | "atlas"
    | "blueprints"
    | "blueprint"
    | "passwords"
    | "projects"
    | "project"
  >("home");
  // Back-navigation history — locations we can pop back to. $state so the
  // back button's enabled state stays reactive.
  navStack = $state<NavLoc[]>([]);
  private suppressNav = false;
  lists = $state<ListSummary[]>([]);
  selected = $state<List | null>(null);
  todos = $state<Todo[]>([]);
  // Tag badges for the currently-loaded list, keyed by todo id (Sprint 69) —
  // loaded in one query alongside the todos so rows render tags without N+1.
  todoTags = $state<Record<number, Tag[]>>({});
  loading = $state(true);
  error = $state<string | null>(null);
  flash = $state<string | null>(null);
  helpOpen = $state(false);
  // "+ Add" (create-entity) modal — page-level so it isn't trapped in the
  // sidebar's `isolate` stacking context (which painted it under the view).
  addModalOpen = $state(false);
  // Global command palette (⌘K) + in-app formatting reference.
  paletteOpen = $state(false);
  formattingHelpOpen = $state(false);
  // Collapse the sidebar for distraction-free, full-width reading.
  sidebarCollapsed = $state(false);

  // Second (reference) pane — a read-only note / blueprint / board shown beside
  // the main editing pane. `splitRef === null` while open shows a picker.
  splitOpen = $state(false);
  splitRef = $state<{
    kind: "note" | "blueprint" | "board";
    id: number;
    title: string;
  } | null>(null);

  toggleSplit() {
    this.splitOpen = !this.splitOpen;
    if (!this.splitOpen) this.splitRef = null;
  }
  openSplitRef(kind: "note" | "blueprint" | "board", id: number, title: string) {
    this.splitRef = { kind, id, title };
    this.splitOpen = true;
  }
  closeSplit() {
    this.splitOpen = false;
    this.splitRef = null;
  }

  toggleSidebar() {
    this.sidebarCollapsed = !this.sidebarCollapsed;
  }

  // The wide views (Atlas, Ledger, Mirror) ALWAYS open with the sidebar
  // collapsed, every time, even from another wide view or after ⌘\ reopened
  // it there. Leaving them for any other view brings it back if it was
  // showing before the first wide view (routes/+page.svelte calls
  // leaveWideView). null = not in a wide view.
  private sidebarBeforeWide: boolean | null = null;
  private collapseForWideView() {
    if (this.sidebarBeforeWide === null) this.sidebarBeforeWide = !this.sidebarCollapsed;
    this.sidebarCollapsed = true;
  }
  leaveWideView() {
    if (this.sidebarBeforeWide === null) return;
    if (this.sidebarBeforeWide) this.sidebarCollapsed = false;
    this.sidebarBeforeWide = null;
  }


  notes = $state<NoteSummary[]>([]);
  selectedNote = $state<Note | null>(null);


  allTodos = $state<TodoHit[]>([]);

  indexDoc = $state<IndexDoc>({ body: "", updatedAt: "" });

  // The Mirror (Sprint 46). Loaded lazily on openMirror(); refetched when
  // stale or after any list/entity mutation (invalidateMirror in refreshLists).
  mirror = $state<MirrorData | null>(null);
  mirrorLoading = $state(false);
  private mirrorLoadedAt = 0;
  private static MIRROR_TTL_MS = 15_000;


  // When the home page is shown, this is the date pre-selected in the
  // day-detail panel. Null means "don't pre-select" (older behavior).
  homeFocusedDate = $state<string | null>(null);

  searchQuery = $state("");
  searchResults = $state<TodoHit[]>([]);
  stats = $state<Stats>({ totalLists: 0, totalTodos: 0, streak: 0 });
  dailyStats = $state<DayStats[]>([]);
  // Combined per-day activity (todos done + notes/blueprints created)
  // for the Focus-mode contribution graph.
  activityStats = $state<ActivityDay[]>([]);

  selectedTodoId = $state<number | null>(null);
  // The full Todo shown in the detail modal. Set by selectTodo (from the open
  // list, or fetched by id when opened from the Ledger where no list is
  // loaded). The Inspector renders whenever this is non-null, on any view.
  detailTodo = $state<Todo | null>(null);
  selectedTodoTags = $state<Tag[]>([]);
  allTags = $state<Tag[]>([]);

  // Focus mode (Sprint 28): a full-screen aurora "screensaver" overlay that
  // shows today's list. Its todo state is independent of `this.todos` so
  // entering/exiting never disturbs whatever view is open behind the overlay.
  focusMode = $state(false);
  focusTodos = $state<Todo[]>([]);
  focusListId = $state<number | null>(null);
  focusListTitle = $state<string | null>(null);
  // Sprint 78: Focus can show today's list or the whole week as a READ-ONLY
  // board (today's column emphasized). Separate from `week` so the planner's
  // own navigation is never disturbed. The choice persists per device.
  focusWeek = $state<WeekData | null>(null);
  // Open (not done) tasks across Mon–Fri of the current week — drives the
  // macOS Dock badge on the app icon (Sprint 79). Refreshed with the lists.
  weekOpenCount = $state(0);
  focusView = $state<"today" | "week">(
    (() => {
      try {
        return localStorage.getItem("focusView") === "today" ? "today" : "week";
      } catch {
        return "week";
      }
    })(),
  );

  // Home "Today" card (Sprint 48). Today's list + its todos, loaded
  // independently of `this.todos` so the Home card is self-contained.
  homeListId = $state<number | null>(null);
  homeTodos = $state<Todo[]>([]);

  // Sidebar pin order (Sprint 49): "kind:id" → position. Drives the unified
  // Pinned list's order; rewritten wholesale on drag-and-drop reorder.
  pinOrder = $state<Record<string, number>>({});

  async loadPinOrder() {
    const rows = await getPinOrder();
    const m: Record<string, number> = {};
    for (const r of rows) m[`${r.kind}:${r.entityId}`] = r.position;
    this.pinOrder = m;
  }

  // Persist a new pinned order (array of "kind:id" keys, top → bottom).
  async reorderPins(keys: string[]) {
    const order = keys.map((k) => {
      const i = k.indexOf(":");
      return { kind: k.slice(0, i), entityId: Number(k.slice(i + 1)) };
    });
    const m: Record<string, number> = {};
    keys.forEach((k, idx) => (m[k] = idx));
    this.pinOrder = m; // optimistic
    await setPinOrder(order);
  }

  // Backlog (Sprint 29): a single durable list for unscheduled tasks. `backlogId`
  // is cached once resolved; `backlogPending` drives the sidebar badge.
  backlogId = $state<number | null>(null);
  backlogPending = $state(0);

  // Passwords vault (Sprint 41). Only metadata (id + title) lives here; the key
  // and plaintext passwords stay in the Rust backend.
  vaultInitialized = $state(false);
  vaultUnlocked = $state(false);
  secrets = $state<SecretMeta[]>([]);
  private vaultIdleTimer: ReturnType<typeof setTimeout> | null = null;
  private static VAULT_IDLE_MS = 5 * 60 * 1000;

  private flashToken = 0;
  setFlash(msg: string, ms = 2000) {
    this.flash = msg;
    const token = ++this.flashToken;
    setTimeout(() => {
      if (this.flashToken === token) this.flash = null;
    }, ms);
  }

  selectedTodo(): Todo | null {
    if (this.selectedTodoId === null) return null;
    return this.todos.find((t) => t.id === this.selectedTodoId) ?? null;
  }

  async init() {
    this.loading = true;
    this.error = null;
    try {
      // Do NOT auto-create today's list — that would silently create empty
      // lists on weekends or days the user doesn't intend to plan. Today's
      // list is created explicitly via the sidebar's "Create today's list"
      // button when the user wants it.
      this.lists = await listAll();
      this.stats = await getStats();
      this.dailyStats = await getDailyStats(null, null);
      this.activityStats = await getActivityStats();
      this.backlogPending = await listBacklogPending();
      this.checkins = await listCheckins();
      this.voiceNotes = await listVoiceNotes();
      this.allTags = await listTags();
      this.notes = await listNotes();
      this.allTodos = await listAllTodos();
      void this.refreshWeekBadge();
      this.indexDoc = await getIndexDoc();
      await this.refreshFeedbackBoards();
      await this.refreshBlueprints();
      await this.loadPinOrder();
      await this.loadProjects();
    } catch (e) {
      this.error = String(e);
    } finally {
      this.loading = false;
    }
  }

  // ---- Back navigation ----

  // Snapshot the CURRENT location so we can return to it later.
  private snapshotLoc(): NavLoc | null {
    switch (this.view) {
      case "home":
        return { view: "home" };
      case "list":
        return this.selected ? { view: "list", id: this.selected.id } : null;
      case "note":
        return this.selectedNote
          ? { view: "note", id: this.selectedNote.id }
          : null;
      case "feedback-board":
        return this.selectedFeedbackBoardId !== null
          ? { view: "feedback-board", id: this.selectedFeedbackBoardId }
          : { view: "feedback" };
      case "blueprint":
        return this.selectedBlueprint !== null
          ? { view: "blueprint", id: this.selectedBlueprint.id }
          : { view: "blueprints" };
      case "project":
        return this.selectedProjectId !== null
          ? { view: "project", id: this.selectedProjectId }
          : { view: "projects" };
      case "projects":
      case "index":
      case "mirror":
      case "feedback":
      case "activity":
      case "ledger":
      case "planner":
      case "hub":
      case "atlas":
      case "blueprints":
      case "passwords":
        return { view: this.view };
      default:
        return null;
    }
  }

  // Called at the top of every navigation entry point: pushes where we ARE now
  // so a later back() can return. No-op while restoring (suppressNav) and when
  // the destination would duplicate the current top of stack.
  private recordNav() {
    // Any real navigation closes an open task detail modal (it renders on
    // `detailTodo` regardless of view, so it must not linger across a nav).
    this.detailTodo = null;
    if (this.suppressNav) return;
    const loc = this.snapshotLoc();
    if (!loc) return;
    const top = this.navStack[this.navStack.length - 1] as
      | (NavLoc & { id?: number })
      | undefined;
    if (top && top.view === loc.view && top.id === (loc as { id?: number }).id) {
      return;
    }
    // Cap the stack so it can't grow without bound.
    this.navStack = [...this.navStack, loc].slice(-50);
  }

  get canGoBack(): boolean {
    return this.navStack.length > 0;
  }

  async back() {
    if (this.navStack.length === 0) return;
    const stack = [...this.navStack];
    const loc = stack.pop()!;
    this.navStack = stack;
    this.suppressNav = true;
    try {
      switch (loc.view) {
        case "home":
          await this.goHome();
          break;
        case "list":
          await this.select(loc.id);
          break;
        case "note":
          await this.selectNote(loc.id);
          break;
        case "index":
          await this.openIndex();
          break;
        case "mirror":
          await this.openMirror();
          break;
        case "feedback":
          await this.openFeedback();
          break;
        case "feedback-board":
          await this.openFeedbackBoard(loc.id);
          break;
        case "activity":
          await this.openActivity();
          break;
        case "ledger":
          await this.openLedger();
          break;
        case "planner":
          await this.openPlanner();
          break;
        case "hub":
          await this.openHub();
          break;
        case "atlas":
          await this.openAtlas();
          break;
        case "blueprints":
          await this.openBlueprints();
          break;
        case "blueprint":
          await this.openBlueprint(loc.id);
          break;
        case "passwords":
          await this.openPasswords();
          break;
        case "projects":
          await this.openProjects();
          break;
        case "project":
          await this.openProject(loc.id);
          break;
      }
    } finally {
      this.suppressNav = false;
    }
  }

  async goHome(focusToday = false) {
    this.recordNav();
    this.view = "home";
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
    if (focusToday) this.homeFocusedDate = todayIso();
    // Defensive: refresh stats + daily grid so the welcome page always
    // reflects the latest state, even if some mutation slipped past.
    try {
      this.stats = await getStats();
      this.dailyStats = await getDailyStats(null, null);
      this.lists = await listAll();
      this.notes = await listNotes();
      this.allTodos = await listAllTodos();
      await this.refreshFeedbackBoards();
    } catch (e) {
      this.error = String(e);
    }
  }

  // ---- Notes ----

  async refreshNotes() {
    this.notes = await listNotes();
  }

  async selectNote(id: number) {
    this.recordNav();
    try {
      this.view = "note";
      this.selected = null;
      this.todos = [];
      this.selectedTodoId = null;
      this.selectedTodoTags = [];
      this.selectedNote = await noteById(id);
    } catch (e) {
      this.error = String(e);
    }
  }

  async newNote(date?: string, title?: string) {
    const targetDate = date ?? todayIso();
    const finalTitle = title ?? `Note — ${defaultListTitleForDate(targetDate)}`;
    const created = await createNoteIpc(finalTitle, targetDate);
    await this.refreshNotes();
    await this.selectNote(created.id);
  }

  async renameSelectedNote(title: string) {
    if (!this.selectedNote) return;
    const updated = await renameNoteIpc(this.selectedNote.id, title);
    this.selectedNote = updated;
    await this.refreshNotes();
  }

  async updateSelectedNoteBody(body: string) {
    if (!this.selectedNote) return;
    if (body === this.selectedNote.body) return;
    const updated = await updateNoteBody(this.selectedNote.id, body);
    this.selectedNote = updated;
    await this.refreshNotes();
  }

  async deleteSelectedNote() {
    if (!this.selectedNote) return;
    const ok = await confirm(
      `"${this.selectedNote.title}" will be permanently removed.`,
      { title: "Delete this note?", kind: "warning" },
    );
    if (!ok) return;
    await deleteNoteIpc(this.selectedNote.id);
    this.selectedNote = null;
    this.view = "home";
    await this.refreshNotes();
    this.setFlash("Note deleted");
  }

  // ---- Quick actions (Stream Deck / ⌘⇧ shortcuts) ----

  // Open today's list if one exists (never auto-creates — Sprint 11). Mirrors
  // the sidebar's detection: today's date, not archived, lowest id wins.
  async openTodayList() {
    const today = todayIso();
    const candidates = this.lists.filter(
      (l) => l.date === today && !l.archived,
    );
    if (candidates.length === 0) {
      this.setFlash("No list for today yet — create it with the sidebar's Today button");
      return;
    }
    const list = candidates.reduce((a, b) => (b.id < a.id ? b : a));
    await this.select(list.id);
  }

  // ---- Focus mode (Sprint 28) ----

  // Resolve today's list (same detection as openTodayList / the sidebar) and
  // load its todos into the independent focus state, then show the overlay.
  // Never auto-creates a list (Sprint 11) — an absent list shows an empty
  // state that offers createFocusToday().
  async enterFocus() {
    const today = todayIso();
    const candidates = this.lists.filter(
      (l) => l.date === today && !l.archived,
    );
    if (candidates.length === 0) {
      this.focusListId = null;
      this.focusListTitle = null;
      this.focusTodos = [];
    } else {
      const list = candidates.reduce((a, b) => (b.id < a.id ? b : a));
      this.focusListId = list.id;
      this.focusListTitle = list.title;
      this.focusTodos = await listTodos(list.id);
    }
    // Refresh the contribution graph data so it reflects everything created
    // since the app loaded (notes/blueprints as well as todos).
    this.activityStats = await getActivityStats();
    this.focusMode = true;
    if (this.focusView === "week") void this.loadFocusWeek();
  }

  async refreshWeekBadge() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const fri = new Date(d);
    fri.setDate(d.getDate() + 4);
    const iso = (x: Date) =>
      `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    try {
      const w = await getWeek(iso(d), iso(fri));
      const weekLists = new Set(w.lists.filter((l) => !l.isBacklog).map((l) => l.id));
      this.weekOpenCount = w.todos.filter((t) => weekLists.has(t.listId) && !t.completed).length;
    } catch (e) {
      console.warn("[dock badge] couldn't count this week's open tasks:", e);
    }
  }

  setFocusView(v: "today" | "week") {
    this.focusView = v;
    try {
      localStorage.setItem("focusView", v);
    } catch {
      /* storage unavailable — keep the in-memory choice */
    }
    if (v === "week") void this.loadFocusWeek();
  }

  // Mon–Fri of the current week (read-only; viewing never creates a list).
  async loadFocusWeek() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const iso = (x: Date) =>
      `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    const fri = new Date(d);
    fri.setDate(d.getDate() + 4);
    try {
      this.focusWeek = await getWeek(iso(d), iso(fri));
    } catch (e) {
      this.error = String(e);
    }
  }

  exitFocus() {
    this.focusMode = false;
  }

  // Create today's list from within Focus and load it in place.
  async createFocusToday() {
    const created = await createList(
      defaultListTitleForDate(todayIso()),
      todayIso(),
    );
    this.focusListId = created.id;
    this.focusListTitle = created.title;
    this.focusTodos = await listTodos(created.id);
    await this.refreshLists();
    // "lolcommits"-style camera check-in (opt-in) — same as newList().
    void this.maybeCaptureCheckin(created.id);
  }

  // Toggle a todo shown in Focus. Updates the independent focus state, and —
  // if that same list is the one open behind the overlay — keeps this.todos
  // in sync so the underlying view reflects the change on exit.
  async toggleFocusTodo(todo: Todo) {
    const updated = await toggleTodo(todo.id);
    this.focusTodos = this.focusTodos.map((t) =>
      t.id === updated.id ? updated : t,
    );
    if (this.selected && this.selected.id === updated.listId) {
      this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
    }
    await this.refreshLists();
  }

  // Start/pause a task from Focus mode (Sprint 72).
  async setFocusTodoStatus(todo: Todo, status: TodoStatus) {
    const updated = await setTodoStatus(todo.id, status);
    this.focusTodos = this.focusTodos.map((t) =>
      t.id === updated.id ? updated : t,
    );
    if (this.selected && this.selected.id === updated.listId) {
      this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
    }
    this.patchDetail(updated);
    await this.refreshLists();
  }

  // ---- Home "Today" card (Sprint 48) ----

  // Resolve today's list (same detection as Focus) and load its todos. Never
  // auto-creates (Sprint 11) — an absent list shows the Create CTA.
  async loadHomeToday() {
    const today = todayIso();
    const candidates = this.lists.filter((l) => l.date === today && !l.archived);
    if (candidates.length === 0) {
      this.homeListId = null;
      this.homeTodos = [];
    } else {
      const list = candidates.reduce((a, b) => (b.id < a.id ? b : a));
      this.homeListId = list.id;
      this.homeTodos = await listTodos(list.id);
    }
  }

  async createHomeToday() {
    const created = await createList(
      defaultListTitleForDate(todayIso()),
      todayIso(),
    );
    this.homeListId = created.id;
    this.homeTodos = [];
    await this.refreshLists();
    // "lolcommits"-style camera check-in (opt-in) — same as newList().
    void this.maybeCaptureCheckin(created.id);
  }

  async toggleHomeTodo(todo: Todo) {
    const updated = await toggleTodo(todo.id);
    this.homeTodos = this.homeTodos.map((t) => (t.id === updated.id ? updated : t));
    // Keep the underlying list view in sync if it happens to be open.
    if (this.selected && this.selected.id === updated.listId) {
      this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
    }
    await this.refreshLists();
  }

  // Start/pause a task from the Home Today card (Sprint 71).
  async setHomeTodoStatus(todo: Todo, status: TodoStatus) {
    const updated = await setTodoStatus(todo.id, status);
    this.homeTodos = this.homeTodos.map((t) => (t.id === updated.id ? updated : t));
    if (this.selected && this.selected.id === updated.listId) {
      this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
    }
    await this.refreshLists();
  }

  async addHomeTodo(text: string) {
    const t = text.trim();
    if (!t || this.homeListId === null) return;
    const created = await createTodo(this.homeListId, t);
    this.homeTodos = [...this.homeTodos, created];
    // Keep the list view's todos in sync if that same list is open behind Home
    // (select() short-circuits on re-selecting it, so it won't reload otherwise).
    if (this.selected && this.selected.id === this.homeListId) {
      this.todos = [...this.todos, created];
    }
    await this.refreshLists();
  }


  // ---- Index doc ----

  async openIndex() {
    this.recordNav();
    this.view = "index";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
    try {
      this.indexDoc = await getIndexDoc();
    } catch (e) {
      this.error = String(e);
    }
  }

  async saveIndex(body: string) {
    if (body === this.indexDoc.body) return;
    this.indexDoc = await updateIndexDoc(body);
  }

  // ---- The Hub (Sprint 75) — a tabbed knowledge index; pages are their own
  // entity (hub_pages), separate from notes. ----
  hubPages = $state<HubPage[]>([]);
  hubMeta = $state<HubMeta>({ title: "My Knowledge Base", subtitle: "" });
  hubActiveId = $state<number | null>(null);

  async openHub() {
    this.recordNav();
    this.view = "hub";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
    await this.loadHub();
  }

  async loadHub() {
    try {
      [this.hubMeta, this.hubPages] = await Promise.all([getHubMeta(), listHubPages()]);
      if (this.hubActiveId === null || !this.hubPages.some((p) => p.id === this.hubActiveId)) {
        this.hubActiveId = this.hubPages[0]?.id ?? null;
      }
    } catch (e) {
      this.error = String(e);
    }
  }

  async addHubPage() {
    const page = await createHubPage("New tab");
    this.hubPages = [...this.hubPages, page];
    this.hubActiveId = page.id;
  }

  async renameHubPage(id: number, title: string) {
    const t = title.trim();
    if (!t) return;
    const updated = await updateHubPage(id, { title: t });
    this.hubPages = this.hubPages.map((p) => (p.id === id ? updated : p));
  }

  async saveHubPageBody(id: number, body: string) {
    const updated = await updateHubPage(id, { body });
    this.hubPages = this.hubPages.map((p) => (p.id === id ? updated : p));
  }

  async removeHubPage(id: number) {
    await deleteHubPage(id);
    const idx = this.hubPages.findIndex((p) => p.id === id);
    this.hubPages = this.hubPages.filter((p) => p.id !== id);
    if (this.hubActiveId === id) {
      this.hubActiveId = this.hubPages[Math.max(0, idx - 1)]?.id ?? this.hubPages[0]?.id ?? null;
    }
  }

  async reorderHubPages(orderedIds: number[]) {
    const byId = new Map(this.hubPages.map((p) => [p.id, p] as const));
    this.hubPages = orderedIds.map((id) => byId.get(id)).filter((p): p is HubPage => !!p);
    await reorderHubPages(orderedIds);
  }

  async saveHubMeta(title: string, subtitle: string) {
    this.hubMeta = await updateHubMeta(title, subtitle);
  }

  // ---- The Atlas (Sprint 80) — a hexagon map of notes, blueprints and boards.
  // Geometry lives in $lib/atlas/hexgrid.ts; mutations are optimistic and
  // reload from the DB if a save fails. ----
  atlas = $state<AtlasData | null>(null);

  async openAtlas() {
    this.recordNav();
    this.collapseForWideView();
    this.view = "atlas";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
    await this.loadAtlas();
  }

  async loadAtlas() {
    try {
      this.atlas = await getAtlas();
    } catch (e) {
      this.error = String(e);
    }
  }

  private async atlasTry(fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (e) {
      this.setFlash(`Couldn't save the Atlas: ${e}`, 3500);
      await this.loadAtlas();
    }
  }

  /** Upsert cells in one batch: place, move, swap, cluster move, group, highlight. */
  async atlasSaveCells(cells: AtlasCell[]) {
    if (!this.atlas || cells.length === 0) return;
    const key = (c: AtlasCell) => `${c.kind}:${c.entityId}`;
    const incoming = new Set(cells.map(key));
    this.atlas.cells = [...this.atlas.cells.filter((c) => !incoming.has(key(c))), ...cells];
    await this.atlasTry(() => saveAtlasCells(cells));
  }

  async atlasRemoveCell(kind: AtlasKind, entityId: number) {
    if (!this.atlas) return;
    this.atlas.cells = this.atlas.cells.filter((c) => !(c.kind === kind && c.entityId === entityId));
    await this.atlasTry(() => removeAtlasCell(kind, entityId));
  }

  async atlasCreateGroup(name: string, color: string) {
    if (!this.atlas) return null;
    try {
      const g = await createAtlasGroup(name, color);
      this.atlas.groups = [...this.atlas.groups, g];
      return g;
    } catch (e) {
      this.setFlash(`Couldn't add the group: ${e}`, 3500);
      return null;
    }
  }

  async atlasUpdateGroup(id: number, name: string, color: string) {
    if (!this.atlas) return;
    this.atlas.groups = this.atlas.groups.map((g) => (g.id === id ? { ...g, name, color } : g));
    await this.atlasTry(() => updateAtlasGroup(id, name, color));
  }

  async atlasDeleteGroup(id: number) {
    if (!this.atlas) return;
    this.atlas.groups = this.atlas.groups.filter((g) => g.id !== id);
    this.atlas.cells = this.atlas.cells.map((c) => (c.groupId === id ? { ...c, groupId: null } : c));
    if (this.atlas.meta.activeGroupId === id) this.atlas.meta.activeGroupId = null;
    await this.atlasTry(() => deleteAtlasGroup(id));
  }

  async atlasCreateText(kind: AtlasTextKind, x: number, y: number, text: string) {
    if (!this.atlas) return null;
    try {
      const t = await createAtlasText(kind, x, y, text);
      this.atlas.texts = [...this.atlas.texts, t];
      return t;
    } catch (e) {
      this.setFlash(`Couldn't add the text: ${e}`, 3500);
      return null;
    }
  }

  async atlasUpdateText(t: AtlasText) {
    if (!this.atlas) return;
    this.atlas.texts = this.atlas.texts.map((x) => (x.id === t.id ? t : x));
    await this.atlasTry(() => updateAtlasText(t));
  }

  async atlasDeleteText(id: number) {
    if (!this.atlas) return;
    this.atlas.texts = this.atlas.texts.filter((t) => t.id !== id);
    await this.atlasTry(() => deleteAtlasText(id));
  }

  async atlasSetMeta(hlColor: string, activeGroupId: number | null) {
    if (!this.atlas) return;
    this.atlas.meta = { hlColor, activeGroupId };
    await this.atlasTry(() => setAtlasMeta(hlColor, activeGroupId));
  }

  /** Open a hexagon's entity; back returns to the Atlas. */
  async openAtlasItem(kind: AtlasKind, id: number) {
    if (kind === "note") await this.selectNote(id);
    else if (kind === "blueprint") await this.openBlueprint(id);
    else await this.openFeedbackBoard(id);
  }

  // ---- The Mirror ----

  async openMirror(force = false) {
    this.recordNav();
    this.collapseForWideView();
    this.view = "mirror";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;

    const fresh = Date.now() - this.mirrorLoadedAt < AppStore.MIRROR_TTL_MS;
    if (this.mirror && fresh && !force) return;

    this.mirrorLoading = true;
    try {
      this.mirror = await getMirror();
      this.mirrorLoadedAt = Date.now();
    } catch (e) {
      this.error = String(e);
    } finally {
      this.mirrorLoading = false;
    }
  }

  invalidateMirror() {
    this.mirrorLoadedAt = 0;
  }

  // ---- Master Map ----

  // ---- Passwords vault (Sprint 41) ----

  async openPasswords() {
    this.recordNav();
    this.view = "passwords";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
    await this.refreshVault();
  }

  async refreshVault() {
    try {
      const s = await vaultStatus();
      this.vaultInitialized = s.initialized;
      this.vaultUnlocked = s.unlocked;
      this.secrets = await listSecrets();
      if (s.unlocked) this.armVaultIdle();
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async setupVault(password: string): Promise<boolean> {
    try {
      await vaultSetup(password);
      await this.refreshVault();
      return true;
    } catch (e) {
      this.setFlash(String(e));
      return false;
    }
  }

  // Returns true on success, false on a wrong master password.
  async unlockVault(password: string): Promise<boolean> {
    try {
      const ok = await vaultUnlock(password);
      if (ok) {
        this.vaultUnlocked = true;
        this.armVaultIdle();
      }
      return ok;
    } catch (e) {
      this.setFlash(String(e));
      return false;
    }
  }

  async lockVault() {
    if (this.vaultIdleTimer) {
      clearTimeout(this.vaultIdleTimer);
      this.vaultIdleTimer = null;
    }
    try {
      await vaultLock();
    } catch {
      /* best effort */
    }
    this.vaultUnlocked = false;
  }

  async addSecret(title: string, password: string): Promise<boolean> {
    try {
      await addSecretIpc(title, password);
      this.secrets = await listSecrets();
      this.touchVault();
      return true;
    } catch (e) {
      this.setFlash(String(e));
      return false;
    }
  }

  async updateSecret(
    id: number,
    title: string | null,
    password: string | null,
  ): Promise<boolean> {
    try {
      await updateSecretIpc(id, title, password);
      this.secrets = await listSecrets();
      this.touchVault();
      return true;
    } catch (e) {
      this.setFlash(String(e));
      return false;
    }
  }

  // Returns the plaintext password (the only place it crosses IPC) or null.
  async revealSecret(id: number): Promise<string | null> {
    try {
      const pw = await revealSecretIpc(id);
      this.touchVault();
      return pw;
    } catch (e) {
      this.setFlash(String(e));
      return null;
    }
  }

  async deleteSecret(id: number) {
    try {
      await deleteSecretIpc(id);
      this.secrets = await listSecrets();
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  // Auto-lock: reset the idle timer on activity; fire → lock. Called from a
  // global listener in +page.svelte and after each vault action.
  touchVault() {
    if (this.vaultUnlocked) this.armVaultIdle();
  }
  private armVaultIdle() {
    if (this.vaultIdleTimer) clearTimeout(this.vaultIdleTimer);
    this.vaultIdleTimer = setTimeout(() => {
      void this.lockVault();
      this.setFlash("Vault locked (idle)");
    }, AppStore.VAULT_IDLE_MS);
  }

  // ---- Blueprints (Sprint 22) ----

  blueprints = $state<BlueprintSummary[]>([]);
  blueprintsLoaded = $state(false);
  selectedBlueprint = $state<Blueprint | null>(null);
  blueprintNodes = $state<BlueprintNode[]>([]);
  blueprintEdges = $state<BlueprintEdge[]>([]);
  blueprintLoading = $state(false);

  async openBlueprints() {
    this.recordNav();
    this.view = "blueprints";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
    this.selectedBlueprint = null;
    await this.refreshBlueprints();
  }

  async refreshBlueprints() {
    try {
      this.blueprints = await listBlueprints();
      this.blueprintsLoaded = true;
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async openBlueprint(id: number) {
    this.recordNav();
    this.view = "blueprint";
    this.blueprintLoading = true;
    try {
      const s = await getBlueprint(id);
      this.selectedBlueprint = s.blueprint;
      this.blueprintNodes = s.nodes;
      this.blueprintEdges = s.edges;
    } catch (e) {
      this.setFlash(String(e));
      this.view = "blueprints";
    } finally {
      this.blueprintLoading = false;
    }
  }

  async newBlueprint(title: string) {
    try {
      const created = await createBlueprintIpc(title);
      await this.refreshBlueprints();
      await this.openBlueprint(created.id);
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async renameBlueprint(id: number, title: string) {
    const t = title.trim();
    if (!t) return;
    try {
      const updated = await renameBlueprintIpc(id, t);
      this.blueprints = this.blueprints.map((b) =>
        b.id === id ? { ...b, title: updated.title, updatedAt: updated.updatedAt } : b,
      );
      if (this.selectedBlueprint?.id === id) this.selectedBlueprint = updated;
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async setBlueprintPinned(id: number, pinned: boolean) {
    try {
      await setBlueprintPinnedIpc(id, pinned);
      this.blueprints = this.blueprints.map((b) =>
        b.id === id ? { ...b, pinned } : b,
      );
      if (this.selectedBlueprint?.id === id) {
        this.selectedBlueprint = { ...this.selectedBlueprint, pinned };
      }
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async setBlueprintArchived(id: number, archived: boolean) {
    try {
      await setBlueprintArchivedIpc(id, archived);
      this.blueprints = this.blueprints.map((b) =>
        b.id === id ? { ...b, archived } : b,
      );
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async deleteBlueprint(id: number) {
    const bp = this.blueprints.find((b) => b.id === id);
    const ok = await confirm(
      `"${bp?.title ?? `blueprint ${id}`}" and all its nodes will be permanently removed.`,
      { title: "Delete blueprint?", kind: "warning" },
    );
    if (!ok) return;
    try {
      await deleteBlueprintIpc(id);
      this.blueprints = this.blueprints.filter((b) => b.id !== id);
      if (this.selectedBlueprint?.id === id) {
        this.selectedBlueprint = null;
        this.view = "blueprints";
      }
      this.setFlash("Blueprint deleted");
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async addBlueprintCard(
    title: string,
    x: number,
    y: number,
  ): Promise<BlueprintNode | null> {
    if (!this.selectedBlueprint) return null;
    try {
      const created = await addBlueprintCardIpc(
        this.selectedBlueprint.id,
        title,
        x,
        y,
      );
      this.blueprintNodes = [...this.blueprintNodes, created];
      return created;
    } catch (e) {
      this.setFlash(String(e));
      return null;
    }
  }

  async addBlueprintImageCard(
    imageUrl: string,
    x: number,
    y: number,
    width: number | null,
  ): Promise<BlueprintNode | null> {
    if (!this.selectedBlueprint) return null;
    try {
      const created = await addBlueprintImageCardIpc(
        this.selectedBlueprint.id,
        imageUrl,
        x,
        y,
        width,
      );
      this.blueprintNodes = [...this.blueprintNodes, created];
      return created;
    } catch (e) {
      this.setFlash(String(e));
      return null;
    }
  }

  async addBlueprintFrame(
    x: number,
    y: number,
    width: number,
    height: number,
  ): Promise<BlueprintNode | null> {
    if (!this.selectedBlueprint) return null;
    try {
      const created = await addBlueprintFrameIpc(
        this.selectedBlueprint.id,
        x,
        y,
        width,
        height,
      );
      this.blueprintNodes = [...this.blueprintNodes, created];
      return created;
    } catch (e) {
      this.setFlash(String(e));
      return null;
    }
  }

  async addBlueprintDecorative(
    kind: "text" | "comment" | "title",
    content: string,
    x: number,
    y: number,
  ): Promise<BlueprintNode | null> {
    if (!this.selectedBlueprint) return null;
    try {
      const created = await addBlueprintDecorativeIpc(
        this.selectedBlueprint.id,
        kind,
        content,
        x,
        y,
      );
      this.blueprintNodes = [...this.blueprintNodes, created];
      return created;
    } catch (e) {
      this.setFlash(String(e));
      return null;
    }
  }

  async updateBlueprintCard(
    id: number,
    title: string | null,
    description: string | null,
  ) {
    try {
      const updated = await updateBlueprintCardIpc(id, title, description);
      this.blueprintNodes = this.blueprintNodes.map((n) =>
        n.id === id ? updated : n,
      );
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async setBlueprintCardColor(id: number, color: string | null) {
    try {
      const updated = await setBlueprintCardColorIpc(id, color);
      this.blueprintNodes = this.blueprintNodes.map((n) =>
        n.id === id ? updated : n,
      );
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async updateBlueprintNodeContent(id: number, content: string) {
    try {
      const updated = await updateBlueprintNodeContentIpc(id, content);
      this.blueprintNodes = this.blueprintNodes.map((n) =>
        n.id === id ? updated : n,
      );
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async moveBlueprintNode(id: number, x: number, y: number) {
    try {
      const updated = await moveBlueprintNodeIpc(id, x, y);
      this.blueprintNodes = this.blueprintNodes.map((n) =>
        n.id === id ? updated : n,
      );
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async resizeBlueprintNode(id: number, width: number, height: number) {
    try {
      const updated = await resizeBlueprintNodeIpc(id, width, height);
      this.blueprintNodes = this.blueprintNodes.map((n) =>
        n.id === id ? updated : n,
      );
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async removeBlueprintNode(id: number) {
    try {
      await removeBlueprintNodeIpc(id);
      this.blueprintNodes = this.blueprintNodes.filter((n) => n.id !== id);
      // Edges cascade-delete on the backend; mirror locally.
      this.blueprintEdges = this.blueprintEdges.filter(
        (e) => e.sourceId !== id && e.targetId !== id,
      );
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async addBlueprintEdge(
    sourceId: number,
    targetId: number,
    sourceHandle: string | null,
    targetHandle: string | null,
  ): Promise<BlueprintEdge | null> {
    if (!this.selectedBlueprint) return null;
    try {
      const created = await addBlueprintEdgeIpc(
        this.selectedBlueprint.id,
        sourceId,
        targetId,
        sourceHandle,
        targetHandle,
      );
      this.blueprintEdges = [...this.blueprintEdges, created];
      return created;
    } catch (e) {
      this.setFlash(String(e));
      return null;
    }
  }

  // Sprint 86: shapes, icon nodes, linked items, checklists (all cards).
  async addBlueprintCardVariant(init: BlueprintCardInit): Promise<BlueprintNode | null> {
    if (!this.selectedBlueprint) return null;
    try {
      const created = await addBlueprintCardVariantIpc(this.selectedBlueprint.id, init);
      this.blueprintNodes = [...this.blueprintNodes, created];
      return created;
    } catch (e) {
      this.setFlash(String(e));
      return null;
    }
  }

  async setBlueprintCardIcon(id: number, icon: string) {
    try {
      const updated = await setBlueprintCardIconIpc(id, icon);
      this.blueprintNodes = this.blueprintNodes.map((n) => (n.id === id ? updated : n));
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async setBlueprintEdgeStyle(id: number, style: BlueprintEdgeStyle | null) {
    try {
      const updated = await setBlueprintEdgeStyleIpc(id, style);
      this.blueprintEdges = this.blueprintEdges.map((e) => (e.id === id ? updated : e));
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async setBlueprintEdgeStep(id: number, step: number | null) {
    try {
      const updated = await setBlueprintEdgeStepIpc(id, step);
      this.blueprintEdges = this.blueprintEdges.map((e) => (e.id === id ? updated : e));
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async updateBlueprintEdgeLabel(id: number, label: string | null) {
    try {
      const updated = await updateBlueprintEdgeLabelIpc(id, label);
      this.blueprintEdges = this.blueprintEdges.map((e) =>
        e.id === id ? updated : e,
      );
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async removeBlueprintEdge(id: number) {
    try {
      await removeBlueprintEdgeIpc(id);
      this.blueprintEdges = this.blueprintEdges.filter((e) => e.id !== id);
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  // ---- Pin toggles (shared) ----

  async toggleSelectedNotePin() {
    if (!this.selectedNote) return;
    const next = !this.selectedNote.pinned;
    this.selectedNote = await setNotePinned(this.selectedNote.id, next);
    await this.refreshNotes();
    this.setFlash(next ? "Pinned" : "Unpinned");
  }

  async toggleSelectedListPin() {
    if (!this.selected) return;
    const next = !this.selected.pinned;
    this.selected = await setListPinned(this.selected.id, next);
    await this.refreshLists();
    this.setFlash(next ? "Pinned" : "Unpinned");
  }

  // ---- Pin (per-kind, by id; for Summary's row actions) ----

  async setNotePinnedById(id: number, pinned: boolean) {
    await setNotePinned(id, pinned);
    await this.refreshNotes();
    this.setFlash(pinned ? "Pinned" : "Unpinned");
  }

  async setListPinnedById(id: number, pinned: boolean) {
    await setListPinned(id, pinned);
    await this.refreshLists();
    this.setFlash(pinned ? "Pinned" : "Unpinned");
  }

  // ---- Archive (per-kind, called from Summary view) ----

  async setNoteArchived(id: number, archived: boolean) {
    await setNoteArchived(id, archived);
    await this.refreshNotes();
    this.setFlash(archived ? "Archived" : "Unarchived");
  }


  async setListArchived(id: number, archived: boolean) {
    if (archived) await archiveList(id);
    else await restoreList(id);
    await this.refreshLists();
    this.setFlash(archived ? "Archived" : "Unarchived");
  }

  // ---- Generic "new entity" used by the sidebar's Add modal ----

  async newEntity(
    kind: "note" | "blueprint" | "board",
    title: string,
  ) {
    const t = title.trim();
    if (kind === "note") {
      const finalTitle = t || `Note — ${defaultListTitleForDate(todayIso())}`;
      await this.newNote(undefined, finalTitle);
    } else if (kind === "blueprint") {
      await this.newBlueprint(t || "New blueprint");
    } else {
      await this.newFeedbackBoard(t || "New board");
    }
  }

  // ---- Delete by id (used by Summary view's list rows) ----

  async deleteNoteById(id: number) {
    const note = this.notes.find((n) => n.id === id);
    const label = note?.title ?? `note ${id}`;
    const ok = await confirm(`"${label}" will be permanently removed.`, {
      title: "Delete this note?",
      kind: "warning",
    });
    if (!ok) return;
    await deleteNoteIpc(id);
    await this.refreshNotes();
    if (this.selectedNote?.id === id) this.selectedNote = null;
    this.setFlash("Note deleted");
  }

  async select(id: number) {
    this.recordNav();
    this.view = "list";
    this.selectedNote = null;
    if (this.selected?.id === id) return;
    try {
      this.selected = await listById(id);
      this.todos = await listTodos(id);
      await this.loadTodoTags(id);
      this.selectedTodoId = null;
      this.selectedTodoTags = [];
    } catch (e) {
      this.error = String(e);
    }
  }

  // Load every tag link for the open list into `todoTags` (keyed by todo id)
  // in a single query, so the list rows can show colored badges.
  async loadTodoTags(listId: number) {
    const rows = await listTodoTags(listId);
    const map: Record<number, Tag[]> = {};
    for (const r of rows) {
      (map[r.todoId] ??= []).push({ id: r.id, name: r.name, color: r.color });
    }
    this.todoTags = map;
  }

  async refreshLists() {
    this.lists = await listAll();
    this.stats = await getStats();
    this.dailyStats = await getDailyStats(null, null);
    this.activityStats = await getActivityStats();
    this.backlogPending = await listBacklogPending();
    void this.refreshWeekBadge();
    // The Mirror's terrain depends on lists/tasks — refetch next open.
    this.invalidateMirror();
    // The Ledger depends on tasks too — mark it stale.
    this.invalidateLedger();
    // …and so do the Library's "Every task" list and project pages.
    this.taskRowsStale = true;
  }

  // ---- Backlog (Sprint 29) ----

  // Resolve (and cache) the id of the single backlog list, creating it on the
  // backend if it doesn't exist yet.
  async ensureBacklog(): Promise<number> {
    if (this.backlogId !== null) return this.backlogId;
    const bl = await listBacklog();
    this.backlogId = bl.id;
    return bl.id;
  }

  async openBacklog() {
    const id = await this.ensureBacklog();
    await this.select(id);
  }

  // Move a task off a daily list into the backlog.
  async sendTodoToBacklog(todo: Todo) {
    const backlogId = await this.ensureBacklog();
    await moveTodo(todo.id, backlogId);
    // Drop it from whatever list is currently loaded (it left that list).
    this.todos = this.todos.filter((t) => t.id !== todo.id);
    if (this.selectedTodoId === todo.id) this.selectedTodoId = null;
    if (!todo.completed) this.backlogTodos = [...this.backlogTodos, todo];
    await this.refreshLists();
    this.setFlash("Moved to backlog");
  }

  // Pull a backlog task into today's list — creating today's list if needed
  // (an explicit user action, unlike init(); cf. Sprint 11).
  async pullTodoToToday(todo: Todo) {
    const today = await createList(
      defaultListTitleForDate(todayIso()),
      todayIso(),
    );
    await moveTodo(todo.id, today.id);
    this.todos = this.todos.filter((t) => t.id !== todo.id);
    if (this.selectedTodoId === todo.id) this.selectedTodoId = null;
    await this.refreshLists();
    this.setFlash("Pulled to today");
  }

  // ---- Search ----

  async runSearch(query: string, completed: boolean | null = null) {
    this.searchQuery = query;
    if (!query.trim()) {
      this.searchResults = [];
      return;
    }
    this.searchResults = await searchTodos(query, completed);
  }

  clearSearch() {
    this.searchQuery = "";
    this.searchResults = [];
  }

  async goToHit(hit: TodoHit) {
    await this.select(hit.listId);
    await this.selectTodo(hit.id);
    this.clearSearch();
  }

  // ---- Inspector (selected todo) ----

  // Open (or close, with null) the task detail modal. Resolves the full Todo
  // from the open list when present, else fetches it by id — so the modal opens
  // from the Ledger (where no list is loaded) as well as the list view.
  async selectTodo(id: number | null) {
    this.selectedTodoId = id;
    if (id === null) {
      this.detailTodo = null;
      this.selectedTodoTags = [];
      return;
    }
    this.detailTodo = this.todos.find((t) => t.id === id) ?? (await getTodo(id));
    await this.refreshSelectedTags();
  }

  // Delete from the task detail modal, after a native confirmation. Drops the
  // task from every loaded surface and closes the modal (the planner reloads
  // its week when the modal closes).
  async deleteTaskFromDetail(todo: Todo) {
    const title = todo.text.length > 80 ? todo.text.slice(0, 80) + "…" : todo.text;
    const ok = await confirm(`"${title}" will be deleted. This can't be undone.`, {
      title: "Delete this task?",
      kind: "warning",
      okLabel: "Delete",
      cancelLabel: "Keep",
    });
    if (!ok) return;
    try {
      await deleteTodo(todo.id);
    } catch (e) {
      this.setFlash(String(e));
      return;
    }
    this.todos = this.todos.filter((t) => t.id !== todo.id);
    this.homeTodos = this.homeTodos.filter((t) => t.id !== todo.id);
    this.backlogTodos = this.backlogTodos.filter((t) => t.id !== todo.id);
    this.taskRowsStale = true;
    this.invalidateLedger();
    await this.selectTodo(null);
    await this.refreshLists();
    this.setFlash("Task deleted");
  }

  // Keep the open detail modal in sync when a mutation returns a fresh row.
  private patchDetail(updated: Todo) {
    if (this.detailTodo && this.detailTodo.id === updated.id) this.detailTodo = updated;
  }

  async refreshSelectedTags() {
    if (this.selectedTodoId === null) {
      this.selectedTodoTags = [];
      return;
    }
    this.selectedTodoTags = await tagsForTodo(this.selectedTodoId);
  }

  async updateSelectedNotes(notes: string) {
    if (this.selectedTodoId === null) return;
    const updated = await updateTodo(this.selectedTodoId, { notes });
    this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
    this.patchDetail(updated);
  }

  async updateSelectedText(text: string) {
    if (this.selectedTodoId === null) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    const updated = await updateTodo(this.selectedTodoId, { text: trimmed });
    this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
    this.patchDetail(updated);
  }

  async addTagToSelected(name: string) {
    if (this.selectedTodoId === null) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    await addTagToTodo(this.selectedTodoId, trimmed);
    await this.refreshSelectedTags();
    // Refresh allTags so the autocomplete includes the newly-created tag.
    this.allTags = await listTags();
    await this.reloadOpenListTags();
  }

  async removeTagFromSelected(tagId: number) {
    if (this.selectedTodoId === null) return;
    await removeTagFromTodo(this.selectedTodoId, tagId);
    await this.refreshSelectedTags();
    await this.reloadOpenListTags();
  }

  // Inline tag edits on a task row (Sprint 84) — any task, not only the one
  // open in the detail window.
  async addTagToTask(todoId: number, name: string) {
    const trimmed = name.trim().replace(/^#/, "");
    if (!trimmed) return;
    try {
      const known = this.allTags.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
      await addTagToTodo(todoId, known?.name ?? trimmed);
      if (!known) this.allTags = await listTags();
      await this.afterTaskTagEdit(todoId);
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async removeTagFromTask(todoId: number, tagId: number) {
    try {
      await removeTagFromTodo(todoId, tagId);
      await this.afterTaskTagEdit(todoId);
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  private async afterTaskTagEdit(todoId: number) {
    await this.reloadOpenListTags();
    if (this.selectedTodoId === todoId) await this.refreshSelectedTags();
    if (this.backlogTodos.some((t) => t.id === todoId)) await this.loadBacklogTodos();
  }

  // Keep the list view's per-row tag badges in sync after an edit in the
  // detail modal (the modal edits `selectedTodoTags`; the rows read `todoTags`).
  // Also mark the Ledger stale so its tag badges refresh.
  private async reloadOpenListTags() {
    if (this.selected) await this.loadTodoTags(this.selected.id);
    this.invalidateLedger();
  }

  async newList(title?: string, date?: string) {
    const targetDate = date ?? todayIso();
    const finalTitle = title ?? defaultListTitleForDate(targetDate);
    const created = await createList(finalTitle, targetDate);
    await this.refreshLists();
    await this.select(created.id);
    // "lolcommits"-style camera check-in (opt-in) — fire and forget so it
    // never blocks list creation.
    void this.maybeCaptureCheckin(created.id);
  }

  // ---- Camera check-ins (Sprint 42) ----

  checkins = $state<Checkin[]>([]);
  capturingCheckin = $state(false);

  private async maybeCaptureCheckin(listId: number) {
    if (!theme.checkinsEnabled || this.capturingCheckin) return;
    this.capturingCheckin = true;
    try {
      const bytes = await captureCheckinGif({ label: checkinStamp(new Date()) });
      const path = await saveImageBytes(Array.from(bytes), "gif");
      const created = await addCheckinIpc(path, listId);
      this.checkins = [created, ...this.checkins];
      this.setFlash("📸 Check-in saved");
    } catch {
      this.setFlash("Check-in skipped — camera unavailable");
    } finally {
      this.capturingCheckin = false;
    }
  }

  // Manually (re)take a check-in for a list, REPLACING any existing one. Unlike
  // maybeCaptureCheckin this ignores the opt-in toggle — clicking the button is
  // itself explicit consent.
  async captureListCheckin(listId: number) {
    if (this.capturingCheckin) return;
    this.capturingCheckin = true;
    try {
      const bytes = await captureCheckinGif({ label: checkinStamp(new Date()) });
      const path = await saveImageBytes(Array.from(bytes), "gif");
      // Remove existing check-ins for this list first (this replaces them).
      for (const c of this.checkins.filter((c) => c.listId === listId)) {
        try {
          await deleteCheckinIpc(c.id);
        } catch {
          /* best-effort */
        }
      }
      const created = await addCheckinIpc(path, listId);
      this.checkins = [created, ...this.checkins.filter((c) => c.listId !== listId)];
      this.setFlash("📸 Check-in updated");
    } catch {
      this.setFlash("Check-in failed — camera unavailable");
    } finally {
      this.capturingCheckin = false;
    }
  }

  async refreshCheckins() {
    try {
      this.checkins = await listCheckins();
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async deleteCheckin(id: number) {
    try {
      await deleteCheckinIpc(id);
      this.checkins = this.checkins.filter((c) => c.id !== id);
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  // ---- Voice notes (Sprint 66) ----
  // On-demand audio recorded per list (start → stop), mirroring the check-ins.
  // Recording a note is explicit consent (no opt-in toggle). Multiple notes per
  // list are allowed — each recording appends.

  voiceNotes = $state<VoiceNote[]>([]);
  // The list currently being recorded (null = not recording). Drives the UI.
  recordingListId = $state<number | null>(null);
  // Active mic's device label + the epoch ms recording began (for the elapsed
  // timer). Both are only meaningful while recordingListId != null.
  recordingMicLabel = $state("");
  recordingStartedAt = $state(0);
  // The active recorder handle — plain (non-reactive) field.
  private voiceRecorder: VoiceRecorder | null = null;

  async startVoiceNote(listId: number) {
    if (this.recordingListId !== null) return; // one recording at a time
    try {
      this.voiceRecorder = await startVoiceRecording();
      this.recordingMicLabel = this.voiceRecorder.label;
      this.recordingStartedAt = Date.now();
      this.recordingListId = listId;
    } catch {
      this.voiceRecorder = null;
      this.recordingListId = null;
      this.setFlash("Couldn't start recording — microphone unavailable");
    }
  }

  async stopVoiceNote() {
    const rec = this.voiceRecorder;
    const listId = this.recordingListId;
    if (!rec || listId === null) return;
    this.voiceRecorder = null;
    this.recordingListId = null;
    this.recordingMicLabel = "";
    try {
      const { bytes, ext, durationMs } = await rec.stop();
      if (bytes.length === 0) {
        this.setFlash("Recording was empty");
        return;
      }
      const path = await saveImageBytes(Array.from(bytes), ext);
      const created = await addVoiceNoteIpc(path, listId, durationMs);
      this.voiceNotes = [created, ...this.voiceNotes];
      this.setFlash("🎙️ Voice note saved");
    } catch {
      this.setFlash("Couldn't save voice note");
    }
  }

  cancelVoiceNote() {
    this.voiceRecorder?.cancel();
    this.voiceRecorder = null;
    this.recordingListId = null;
    this.recordingMicLabel = "";
  }

  // First play of a note stamps `played_at` (stops the orb's "unheard" pulse).
  async markVoiceNotePlayed(id: number) {
    const v = this.voiceNotes.find((x) => x.id === id);
    if (!v || v.playedAt) return;
    try {
      const updated = await markVoiceNotePlayedIpc(id);
      this.voiceNotes = this.voiceNotes.map((x) => (x.id === id ? updated : x));
    } catch {
      /* non-critical */
    }
  }

  async deleteVoiceNote(id: number) {
    try {
      await deleteVoiceNoteIpc(id);
      this.voiceNotes = this.voiceNotes.filter((v) => v.id !== id);
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async selectToday() {
    const today = await listToday();
    await this.select(today.id);
  }

  async renameSelected(title: string) {
    if (!this.selected) return;
    const updated = await renameListIpc(this.selected.id, title);
    this.selected = updated;
    await this.refreshLists();
  }

  async deleteSelected() {
    if (!this.selected) return;
    const ok = await confirm(
      `"${this.selected.title}" will be removed from the sidebar. (You can re-add an empty list for the same day with ⌘N.)`,
      { title: "Delete this list?", kind: "warning" },
    );
    if (!ok) return;
    const archivedId = this.selected.id;
    await archiveList(archivedId);
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    // Fall back to today's list (re-creates it if the user just deleted it).
    const today = await listToday();
    this.selected = today;
    this.todos = await listTodos(today.id);
    await this.refreshLists();
    this.setFlash("List deleted");
  }

  // `raw` may carry inline `#tag` / `@project` tokens (Sprint 84); they're
  // stripped from the title and applied to the new task.
  async addTodo(raw: string) {
    if (!this.selected) return;
    const parsed = parseTaskInput(raw, this.projects);
    if (!parsed.text) return;
    const listId = this.selected.id;
    const created = await createTodo(listId, parsed.text);
    this.todos = [...this.todos, created];
    if (await this.applyTaskMeta(created.id, parsed)) await this.loadTodoTags(listId);
    await this.refreshLists();
  }

  // Sidebar quick add: put a task on TODAY's list from anywhere. Typing a task
  // is an explicit action, so it creates today's list if there isn't one yet
  // (same rule as the planner's add). Every open copy of today's tasks (the
  // list view, Home's Today card, Focus) gets the new row.
  async quickAddToday(raw: string) {
    const parsed = parseTaskInput(raw, this.projects);
    if (!parsed.text) return;
    const date = todayIso();
    const existing = this.lists
      .filter((l) => l.date === date && !l.archived)
      .reduce<(typeof this.lists)[number] | null>((a, b) => (a && a.id < b.id ? a : b), null);
    let listId = existing?.id;
    if (listId == null) {
      const list = await createList(defaultListTitleForDate(date), date);
      listId = list.id;
      void this.maybeCaptureCheckin(list.id);
    }
    const created = await createTodo(listId, parsed.text);
    const tagged = await this.applyTaskMeta(created.id, parsed);
    if (this.selected?.id === listId) {
      this.todos = [...this.todos, created];
      if (tagged) await this.loadTodoTags(listId);
    }
    if (this.homeListId === listId) this.homeTodos = [...this.homeTodos, created];
    if (this.focusListId === listId) this.focusTodos = [...this.focusTodos, created];
    if (this.view === "planner") await this.reloadWeek();
    await this.refreshLists();
    this.setFlash(existing ? "Added to today" : "Created today's list and added the task");
  }

  // Apply parsed inline tags + project to a just-created task. Returns true
  // when tags were added (the caller reloads its tag map).
  private async applyTaskMeta(todoId: number, parsed: ParsedTask): Promise<boolean> {
    try {
      for (const name of parsed.tags) {
        const known = this.allTags.find((t) => t.name.toLowerCase() === name.toLowerCase());
        await addTagToTodo(todoId, known?.name ?? name);
      }
      if (parsed.tags.length) this.allTags = await listTags();
      if (parsed.project) {
        await this.setProject("task", todoId, parsed.project.id);
        this.taskRowsStale = true;
      }
    } catch (e) {
      this.setFlash(String(e));
    }
    return parsed.tags.length > 0;
  }

  // ---- Backlog drawer on a daily list (Sprint 84) ----
  // The backlog's open tasks, shown in a fold-out panel on a day's list so
  // they can be pulled in without going to the planner.
  backlogTodos = $state<Todo[]>([]);
  backlogTodoTags = $state<Record<number, Tag[]>>({});

  async loadBacklogTodos() {
    try {
      const id = await this.ensureBacklog();
      const [todos, links] = await Promise.all([listTodos(id), listTodoTags(id)]);
      this.backlogTodos = todos.filter((t) => !t.completed);
      const m: Record<number, Tag[]> = {};
      for (const l of links) (m[l.todoId] ??= []).push({ id: l.id, name: l.name, color: l.color });
      this.backlogTodoTags = m;
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  // Move a backlog task into the list that's open.
  async pullBacklogTodoHere(todo: Todo) {
    if (!this.selected) return;
    const listId = this.selected.id;
    await moveTodo(todo.id, listId);
    this.backlogTodos = this.backlogTodos.filter((t) => t.id !== todo.id);
    this.todos = await listTodos(listId);
    await this.loadTodoTags(listId);
    await this.refreshLists();
  }

  async deleteBacklogTodo(todo: Todo) {
    await deleteTodo(todo.id);
    this.backlogTodos = this.backlogTodos.filter((t) => t.id !== todo.id);
    await this.refreshLists();
  }

  async toggle(todo: Todo) {
    const updated = await toggleTodo(todo.id);
    this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
    await this.refreshLists();
  }

  // Move a task between open / wip / done (Sprint 69). The backend does the
  // work-time accounting; we just swap in the returned row.
  async setTodoStatus(todo: Todo, status: TodoStatus) {
    const updated = await setTodoStatus(todo.id, status);
    this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
    this.patchDetail(updated);
    await this.refreshLists();
  }

  // Manually set a task's tracked work time (Sprint 71).
  async setTodoWorkSeconds(todo: Todo, seconds: number) {
    const updated = await setTodoWorkSeconds(todo.id, Math.max(0, Math.round(seconds)));
    this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
    this.patchDetail(updated);
  }

  async editTodo(todo: Todo, text: string) {
    const updated = await updateTodo(todo.id, { text });
    this.todos = this.todos.map((t) => (t.id === updated.id ? updated : t));
  }

  async removeTodo(todo: Todo) {
    await deleteTodo(todo.id);
    this.todos = this.todos.filter((t) => t.id !== todo.id);
    await this.refreshLists();
  }

  // Optimistic local reorder during dragover (no IPC yet).
  reorderLocal(orderedIds: number[]) {
    const byId = new Map(this.todos.map((t) => [t.id, t] as const));
    this.todos = orderedIds
      .map((id) => byId.get(id))
      .filter((t): t is Todo => t !== undefined);
  }

  // Commit the current todo order to the server.
  async commitReorder() {
    if (!this.selected) return;
    await reorderTodos(
      this.selected.id,
      this.todos.map((t) => t.id),
    );
  }

  // ---- Feedback kanban ----

  feedbackBoards = $state<FeedbackBoardSummary[]>([]);
  feedbackBoardsLoaded = $state(false);
  selectedFeedbackBoardId = $state<number | null>(null);
  feedbackColumns = $state<FeedbackColumn[]>([]);
  feedbackCards = $state<FeedbackCardSummary[]>([]);
  selectedFeedbackCardId = $state<number | null>(null);
  feedbackComments = $state<FeedbackCardComment[]>([]);

  async openFeedback() {
    this.recordNav();
    this.view = "feedback";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
    this.selectedFeedbackBoardId = null;
    this.selectedFeedbackCardId = null;
    await this.refreshFeedbackBoards();
  }

  async refreshFeedbackBoards(includeArchived = true) {
    this.feedbackBoards = await listFeedbackBoards(includeArchived);
    this.feedbackBoardsLoaded = true;
  }

  async openFeedbackBoard(boardId: number) {
    this.recordNav();
    this.view = "feedback-board";
    this.selectedFeedbackBoardId = boardId;
    this.selectedFeedbackCardId = null;
    this.feedbackComments = [];
    this.feedbackColumns = await listFeedbackColumns(boardId);
    this.feedbackCards = await listFeedbackCards(boardId);
  }

  async refreshFeedbackColumns() {
    if (this.selectedFeedbackBoardId === null) return;
    this.feedbackColumns = await listFeedbackColumns(this.selectedFeedbackBoardId);
  }

  async newFeedbackColumn(name: string) {
    if (this.selectedFeedbackBoardId === null) return;
    const n = name.trim();
    if (!n) return;
    await createFeedbackColumnIpc(this.selectedFeedbackBoardId, n);
    await this.refreshFeedbackColumns();
  }

  async renameFeedbackColumn(id: number, name: string) {
    const n = name.trim();
    if (!n) return;
    await renameFeedbackColumnIpc(id, n);
    await this.refreshFeedbackColumns();
  }

  // Sprint 86: column looks. Optimistic, then the saved row replaces it.
  private patchColumn(id: number, patch: Partial<FeedbackColumn>) {
    this.feedbackColumns = this.feedbackColumns.map((c) => (c.id === id ? { ...c, ...patch } : c));
  }
  private async saveColumn(id: number, patch: Partial<FeedbackColumn>, run: () => Promise<FeedbackColumn>) {
    this.patchColumn(id, patch);
    try {
      const saved = await run();
      this.feedbackColumns = this.feedbackColumns.map((c) => (c.id === id ? saved : c));
    } catch (e) {
      this.setFlash(String(e));
      await this.refreshFeedbackColumns();
    }
  }
  setFeedbackColumnColor(id: number, color: string | null) {
    return this.saveColumn(id, { color }, () => setFeedbackColumnColorIpc(id, color));
  }
  setFeedbackColumnIcon(id: number, icon: string | null) {
    return this.saveColumn(id, { icon }, () => setFeedbackColumnIconIpc(id, icon));
  }
  setFeedbackColumnCollapsed(id: number, collapsed: boolean) {
    return this.saveColumn(id, { collapsed }, () => setFeedbackColumnCollapsedIpc(id, collapsed));
  }
  async setFeedbackCardIcon(id: number, icon: string | null) {
    this.feedbackCards = this.feedbackCards.map((c) => (c.id === id ? { ...c, icon } : c));
    try {
      await setFeedbackCardIconIpc(id, icon);
    } catch (e) {
      this.setFlash(String(e));
    }
    await this.refreshFeedbackCards();
  }

  async moveFeedbackColumn(id: number, left: boolean) {
    this.feedbackColumns = await moveFeedbackColumnIpc(id, left);
  }

  async deleteFeedbackColumn(id: number) {
    const col = this.feedbackColumns.find((c) => c.id === id);
    const cardsInCol = this.feedbackCards.filter((c) => c.columnId === id).length;
    const label = col?.name ?? `column ${id}`;
    const ok = await confirm(
      cardsInCol > 0
        ? `"${label}" and its ${cardsInCol} card${cardsInCol === 1 ? "" : "s"} will be permanently removed.`
        : `"${label}" will be removed.`,
      { title: "Delete column?", kind: "warning" },
    );
    if (!ok) return;
    await deleteFeedbackColumnIpc(id);
    await this.refreshFeedbackColumns();
    await this.refreshFeedbackCards();
    this.setFlash("Column deleted");
  }

  async newFeedbackBoard(title: string) {
    const t = title.trim() || "Untitled board";
    const created = await createFeedbackBoardIpc(t);
    await this.refreshFeedbackBoards();
    await this.openFeedbackBoard(created.id);
  }

  async renameFeedbackBoard(id: number, title: string) {
    const t = title.trim();
    if (!t) return;
    await renameFeedbackBoardIpc(id, t);
    await this.refreshFeedbackBoards();
  }

  async setFeedbackBoardArchived(id: number, archived: boolean) {
    await setFeedbackBoardArchivedIpc(id, archived);
    await this.refreshFeedbackBoards();
    this.setFlash(archived ? "Board archived" : "Board unarchived");
  }

  async setFeedbackBoardPinned(id: number, pinned: boolean) {
    await setFeedbackBoardPinnedIpc(id, pinned);
    await this.refreshFeedbackBoards();
    this.setFlash(pinned ? "Pinned" : "Unpinned");
  }

  async deleteFeedbackBoard(id: number) {
    const board = this.feedbackBoards.find((b) => b.id === id);
    const label = board?.title ?? `board ${id}`;
    const ok = await confirm(
      `"${label}" and all its cards/comments will be permanently removed.`,
      { title: "Delete board?", kind: "warning" },
    );
    if (!ok) return;
    await deleteFeedbackBoardIpc(id);
    await this.refreshFeedbackBoards();
    if (this.selectedFeedbackBoardId === id) {
      this.selectedFeedbackBoardId = null;
      this.feedbackCards = [];
      this.view = "feedback";
    }
    this.setFlash("Board deleted");
  }

  async refreshFeedbackCards() {
    if (this.selectedFeedbackBoardId === null) return;
    this.feedbackCards = await listFeedbackCards(this.selectedFeedbackBoardId);
  }

  async newFeedbackCard(columnId: number, title: string, description = "") {
    const t = title.trim();
    if (!t) return;
    await createFeedbackCardIpc(columnId, t, description);
    await this.refreshFeedbackCards();
  }

  async updateFeedbackCard(
    id: number,
    title: string | null,
    description: string | null,
  ) {
    await updateFeedbackCardIpc(id, title, description);
    await this.refreshFeedbackCards();
  }

  async setFeedbackCardColor(id: number, color: string | null) {
    await setFeedbackCardColorIpc(id, color);
    await this.refreshFeedbackCards();
  }

  async setFeedbackCardTags(id: number, tags: string) {
    await setFeedbackCardTagsIpc(id, tags);
    await this.refreshFeedbackCards();
  }

  async moveFeedbackCard(
    id: number,
    targetColumnId: number,
    targetPosition: number,
  ) {
    await moveFeedbackCardIpc(id, targetColumnId, targetPosition);
    await this.refreshFeedbackCards();
  }

  async deleteFeedbackCard(id: number) {
    const card = this.feedbackCards.find((c) => c.id === id);
    const label = card?.title ?? `card ${id}`;
    const ok = await confirm(`"${label}" will be permanently removed.`, {
      title: "Delete card?",
      kind: "warning",
    });
    if (!ok) return;
    await deleteFeedbackCardIpc(id);
    await this.refreshFeedbackCards();
    if (this.selectedFeedbackCardId === id) {
      this.selectedFeedbackCardId = null;
      this.feedbackComments = [];
    }
    this.setFlash("Card deleted");
  }

  async openFeedbackCard(id: number) {
    this.selectedFeedbackCardId = id;
    this.feedbackComments = await listFeedbackCardComments(id);
  }

  closeFeedbackCard() {
    this.selectedFeedbackCardId = null;
    this.feedbackComments = [];
  }

  async addFeedbackComment(body: string) {
    if (this.selectedFeedbackCardId === null) return;
    const b = body.trim();
    if (!b) return;
    await addFeedbackCardCommentIpc(this.selectedFeedbackCardId, b);
    this.feedbackComments = await listFeedbackCardComments(
      this.selectedFeedbackCardId,
    );
    await this.refreshFeedbackCards();
  }

  async deleteFeedbackComment(id: number) {
    if (this.selectedFeedbackCardId === null) return;
    await deleteFeedbackCardCommentIpc(id);
    this.feedbackComments = await listFeedbackCardComments(
      this.selectedFeedbackCardId,
    );
    await this.refreshFeedbackCards();
  }

  // ---- Activity (the camera check-ins gallery) ----

  async openActivity() {
    this.recordNav();
    this.view = "activity";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
    await this.refreshCheckins();
  }

  // ---- The Ledger (Sprint 81; replaced the Sprint 70 Dashboard) ----

  // Every task, loaded in one call; LedgerView groups by week client-side.
  // `ledgerStale` flips on any task/tag mutation so an open Ledger refetches.
  ledger = $state<LedgerData | null>(null);
  ledgerLoading = $state(false);
  ledgerStale = $state(true);

  async openLedger() {
    this.recordNav();
    this.collapseForWideView();
    this.view = "ledger";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
  }

  invalidateLedger() {
    this.ledgerStale = true;
  }

  // Inline tag edits from the Ledger's list. They patch the loaded ledger in
  // place (no refetch, so the chart doesn't rebuild) and persist.
  async ledgerAddTag(todoId: number, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const tag = await addTagToTodo(todoId, trimmed);
      if (this.ledger && !this.ledger.tags.some((t) => t.todoId === todoId && t.id === tag.id)) {
        this.ledger = {
          ...this.ledger,
          tags: [...this.ledger.tags, { todoId, id: tag.id, name: tag.name, color: tag.color }],
        };
      }
      this.allTags = await listTags();
      if (this.selected) await this.loadTodoTags(this.selected.id);
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async ledgerRemoveTag(todoId: number, tagId: number) {
    if (this.ledger) {
      this.ledger = {
        ...this.ledger,
        tags: this.ledger.tags.filter((t) => !(t.todoId === todoId && t.id === tagId)),
      };
    }
    try {
      await removeTagFromTodo(todoId, tagId);
      if (this.selected) await this.loadTodoTags(this.selected.id);
    } catch (e) {
      this.setFlash(String(e));
      this.invalidateLedger();
    }
  }

  async loadLedger() {
    this.ledgerLoading = true;
    this.ledgerStale = false;
    try {
      this.ledger = await getLedger();
    } catch (e) {
      this.error = String(e);
    } finally {
      this.ledgerLoading = false;
    }
  }

  // ---- Week planner (Sprint 74) ----

  week = $state<WeekData | null>(null);
  weekLoading = $state(false);
  private weekFrom = "";
  private weekTo = "";

  async openPlanner() {
    this.recordNav();
    this.view = "planner";
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
  }

  async loadWeek(from: string, to: string) {
    this.weekFrom = from;
    this.weekTo = to;
    this.weekLoading = true;
    try {
      this.week = await getWeek(from, to);
    } catch (e) {
      this.error = String(e);
    } finally {
      this.weekLoading = false;
    }
  }

  private async reloadWeek() {
    if (this.weekFrom) await this.loadWeek(this.weekFrom, this.weekTo);
  }

  // Add a task to a given day — creating that day's list if it doesn't exist yet
  // (idempotent per date; an explicit planning action, cf. "Pull to today").
  async addWeekTask(date: string, text: string) {
    const t = text.trim();
    if (!t) return;
    const parsed = parseTaskInput(t, this.projects);
    if (!parsed.text) return;
    const list = await createList(defaultListTitleForDate(date), date);
    const created = await createTodo(list.id, parsed.text);
    await this.applyTaskMeta(created.id, parsed);
    await this.reloadWeek();
    await this.refreshLists();
  }

  // Planner: take (or retake) the camera check-in for a day. The click is
  // explicit, so it may create that day's list (idempotent per date) — the same
  // rule as adding a task there; viewing the week never creates one.
  async captureDayCheckin(date: string) {
    if (this.capturingCheckin) return;
    const list = await createList(defaultListTitleForDate(date), date);
    await this.captureListCheckin(list.id);
    await this.reloadWeek();
    await this.refreshLists();
  }

  async addWeekBacklogTask(text: string) {
    const t = text.trim();
    if (!t) return;
    const parsed = parseTaskInput(t, this.projects);
    if (!parsed.text) return;
    const id = await this.ensureBacklog();
    const created = await createTodo(id, parsed.text);
    await this.applyTaskMeta(created.id, parsed);
    await this.reloadWeek();
    await this.refreshLists();
  }

  // Move a task onto a day (creating its list if needed) or into the backlog.
  async moveWeekTask(todoId: number, target: string) {
    const listId =
      target === "backlog"
        ? await this.ensureBacklog()
        : (await createList(defaultListTitleForDate(target), target)).id;
    await moveTodo(todoId, listId);
    await this.reloadWeek();
    await this.refreshLists();
  }

  async toggleWeekTodo(todo: Todo) {
    await toggleTodo(todo.id);
    await this.reloadWeek();
    await this.refreshLists();
  }

  // ---- Projects (Sprint 83) ----
  // A project groups tasks, notes, blueprints and boards; each item belongs to
  // at most one. `projectLinks` maps "kind:id" → project id for every filed
  // item (one query); `taskRows` is every task, loaded on demand for the
  // Library's "Every task" list and project pages.
  projects = $state<Project[]>([]);
  projectLinks = $state<Record<string, number>>({});
  taskRows = $state<TaskRow[]>([]);
  taskRowsLoaded = $state(false);
  taskRowsStale = $state(true);
  selectedProjectId = $state<number | null>(null);

  get selectedProject(): Project | null {
    return this.projects.find((p) => p.id === this.selectedProjectId) ?? null;
  }

  projectIdOf(kind: ProjectItemKind, id: number): number | null {
    return this.projectLinks[`${kind}:${id}`] ?? null;
  }

  projectOf(kind: ProjectItemKind, id: number): Project | null {
    const pid = this.projectIdOf(kind, id);
    return pid === null ? null : (this.projects.find((p) => p.id === pid) ?? null);
  }

  async loadProjects() {
    try {
      const [projects, links] = await Promise.all([listProjects(), listProjectLinks()]);
      const m: Record<string, number> = {};
      for (const l of links) m[`${l.kind}:${l.entityId}`] = l.projectId;
      this.projects = projects;
      this.projectLinks = m;
    } catch (e) {
      this.error = String(e);
    }
  }

  async loadTaskRows() {
    this.taskRowsStale = false;
    try {
      this.taskRows = await listTaskRows();
      this.taskRowsLoaded = true;
    } catch (e) {
      this.error = String(e);
    }
  }

  private leaveForProjects() {
    this.selected = null;
    this.todos = [];
    this.selectedTodoId = null;
    this.selectedTodoTags = [];
    this.selectedNote = null;
  }

  async openProjects() {
    this.recordNav();
    this.view = "projects";
    this.leaveForProjects();
    await this.loadProjects();
    if (this.taskRowsStale) await this.loadTaskRows();
  }

  async openProject(id: number) {
    this.recordNav();
    this.view = "project";
    this.selectedProjectId = id;
    this.leaveForProjects();
    await this.loadProjects();
    if (this.taskRowsStale) await this.loadTaskRows();
  }

  // Create a project; returns it so a picker can file the item right away.
  async newProject(name: string): Promise<Project | null> {
    try {
      const p = await createProjectIpc(name);
      this.projects = [...this.projects, p].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
      return p;
    } catch (e) {
      this.setFlash(String(e));
      return null;
    }
  }

  async patchProject(id: number, patch: ProjectPatch) {
    try {
      const p = await updateProjectIpc(id, patch);
      this.projects = this.projects
        .map((x) => (x.id === id ? p : x))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  async setProjectPinned(id: number, pinned: boolean) {
    await this.patchProject(id, { pinned });
    this.setFlash(pinned ? "Pinned" : "Unpinned");
  }

  async removeProject(id: number) {
    const p = this.projects.find((x) => x.id === id);
    const ok = await confirm(
      `"${p?.name ?? "This project"}" will be deleted. Its tasks, notes, blueprints and boards stay, with no project.`,
      { title: "Delete this project?", kind: "warning" },
    );
    if (!ok) return;
    try {
      await deleteProjectIpc(id);
      this.projects = this.projects.filter((x) => x.id !== id);
      const m: Record<string, number> = {};
      for (const [k, v] of Object.entries(this.projectLinks)) if (v !== id) m[k] = v;
      this.projectLinks = m;
      this.taskRows = this.taskRows.map((t) => (t.projectId === id ? { ...t, projectId: null } : t));
      if (this.view === "project" && this.selectedProjectId === id) {
        this.suppressNav = true;
        try {
          await this.openProjects();
        } finally {
          this.suppressNav = false;
        }
      }
      this.setFlash("Project deleted");
    } catch (e) {
      this.setFlash(String(e));
    }
  }

  // File an item under a project (or take it out with null). Optimistic.
  async setProject(kind: ProjectItemKind, id: number, projectId: number | null) {
    const key = `${kind}:${id}`;
    const before = this.projectLinks[key] ?? null;
    if (before === projectId) return;
    const apply = (pid: number | null) => {
      const m = { ...this.projectLinks };
      if (pid === null) delete m[key];
      else m[key] = pid;
      this.projectLinks = m;
      if (kind === "task") {
        this.taskRows = this.taskRows.map((t) => (t.id === id ? { ...t, projectId: pid } : t));
      }
    };
    apply(projectId);
    try {
      await setItemProject(kind, id, projectId);
    } catch (e) {
      apply(before);
      this.setFlash(String(e));
    }
  }

  // "New" on a project page: create a note, blueprint or board already filed
  // under the project (tasks are made in the daily list / planner, then filed).
  async newInProject(kind: "note" | "blueprint" | "board", projectId: number) {
    try {
      if (kind === "note") {
        await this.newNote(undefined, `Note — ${defaultListTitleForDate(todayIso())}`);
        const id = this.selectedNote?.id;
        if (id != null) await this.setProject("note", id, projectId);
      } else if (kind === "blueprint") {
        await this.newBlueprint("New blueprint");
        const id = this.selectedBlueprint?.id;
        if (id != null) await this.setProject("blueprint", id, projectId);
      } else {
        await this.newFeedbackBoard("New board");
        const id = this.selectedFeedbackBoardId;
        if (id != null) await this.setProject("board", id, projectId);
      }
    } catch (e) {
      this.setFlash(String(e));
    }
  }
}

export const app = new AppStore();
