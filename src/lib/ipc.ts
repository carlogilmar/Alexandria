import { invoke, convertFileSrc } from "@tauri-apps/api/core";

export type List = {
  id: number;
  title: string;
  date: string;
  archived: boolean;
  pinned: boolean;
  isBacklog: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ListSummary = {
  id: number;
  title: string;
  date: string;
  archived: boolean;
  pinned: boolean;
  total: number;
  done: number;
};

export type TodoStatus = "open" | "wip" | "done";

export type Todo = {
  id: number;
  listId: number;
  text: string;
  notes: string | null;
  completed: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
  // Sprint 69: tri-state workflow + work-time tracking.
  status: TodoStatus;
  workSeconds: number;
  wipStartedAt: string | null;
  completedAt: string | null;
};

export type TodoPatch = {
  text?: string;
  notes?: string;
  completed?: boolean;
};

export type Tag = {
  id: number;
  name: string;
  color: string | null;
};

// One (todo, tag) link row for a whole list (Sprint 69).
export type TodoTag = {
  todoId: number;
  id: number;
  name: string;
  color: string | null;
};

// Dashboard (Sprint 70).
export type DashboardTask = {
  id: number;
  text: string;
  status: TodoStatus;
  completed: boolean;
  workSeconds: number;
  createdAt: string;
  completedAt: string | null;
  listDate: string;
};
export type DashboardData = {
  tasks: DashboardTask[];
  tags: TodoTag[];
};

// The Hub (Sprint 75) — tabbed knowledge index; pages are a unique entity.
export type HubPage = {
  id: number;
  title: string;
  body: string;
  position: number;
  createdAt: string;
  updatedAt: string;
};
export type HubPagePatch = { title?: string; body?: string };
export type HubMeta = { title: string; subtitle: string };

// Week planner (Sprint 74).
export type WeekListInfo = {
  id: number;
  date: string;
  title: string;
  isBacklog: boolean;
};
export type WeekData = {
  lists: WeekListInfo[];
  todos: Todo[];
  tags: TodoTag[];
};

export type TodoHit = {
  id: number;
  listId: number;
  listTitle: string;
  listDate: string;
  text: string;
  completed: boolean;
};

export type Stats = {
  totalLists: number;
  totalTodos: number;
  streak: number;
};

export type DayStats = {
  date: string; // YYYY-MM-DD
  total: number;
  done: number;
};

export type ActivityDay = {
  date: string; // YYYY-MM-DD
  count: number; // completed todos + notes/blueprints created that day
};

// "The Mirror" (Sprint 46) — a data-portrait of the whole corpus.
export type MirrorKind = "note" | "blueprint" | "board" | "storyboard";
export type MirrorPoint = {
  kind: MirrorKind;
  id: number;
  title: string;
  createdAt: string;
  mass: number; // unit-native per type; normalised client-side
};
export type MirrorList = {
  id: number;
  date: string; // YYYY-MM-DD
  tasks: number;
  done: number;
};
export type MirrorData = {
  points: MirrorPoint[];
  lists: MirrorList[];
};

export type Note = {
  id: number;
  title: string;
  date: string;
  body: string;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type NoteSummary = {
  id: number;
  title: string;
  date: string;
  pinned: boolean;
  archived: boolean;
  updatedAt: string;
};

export type IndexDoc = {
  body: string;
  updatedAt: string;
};

export type FeedbackBoard = {
  id: number;
  title: string;
  archived: boolean;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
};

export type FeedbackBoardSummary = {
  id: number;
  title: string;
  archived: boolean;
  pinned: boolean;
  cardCount: number;
  updatedAt: string;
};

export type FeedbackColumn = {
  id: number;
  boardId: number;
  name: string;
  position: number;
  createdAt: string;
};

export type FeedbackCard = {
  id: number;
  boardId: number;
  columnId: number;
  title: string;
  description: string;
  color: string | null;
  tags: string;
  position: number;
  createdAt: string;
  updatedAt: string;
};

export type FeedbackCardSummary = FeedbackCard & {
  commentCount: number;
};

export type FeedbackCardComment = {
  id: number;
  cardId: number;
  body: string;
  createdAt: string;
};

export type WeeklyActivity = {
  weekStart: string;
  notes: number;
  lists: number;
};

// Lists
export const listToday = () => invoke<List>("list_today");
export const listById = (id: number) => invoke<List>("list_by_id", { id });
export const listBacklog = () => invoke<List>("list_backlog");
export const listBacklogPending = () => invoke<number>("list_backlog_pending");
export const listAll = (opts?: {
  from?: string;
  to?: string;
  includeArchived?: boolean;
}) => invoke<ListSummary[]>("list_all", opts ?? {});
export const createList = (title: string, date: string) =>
  invoke<List>("create_list", { title, date });
export const renameList = (id: number, title: string) =>
  invoke<List>("rename_list", { id, title });
export const archiveList = (id: number) => invoke<List>("archive_list", { id });
export const restoreList = (id: number) => invoke<List>("restore_list", { id });
export const setListPinned = (id: number, pinned: boolean) =>
  invoke<List>("set_list_pinned", { id, pinned });

// Todos
export const listTodos = (listId: number) =>
  invoke<Todo[]>("list_todos", { listId });
export const getTodo = (id: number) => invoke<Todo>("get_todo", { id });
export const createTodo = (listId: number, text: string) =>
  invoke<Todo>("create_todo", { listId, text });
export const updateTodo = (id: number, patch: TodoPatch) =>
  invoke<Todo>("update_todo", { id, patch });
export const toggleTodo = (id: number) => invoke<Todo>("toggle_todo", { id });
export const setTodoStatus = (id: number, status: TodoStatus) =>
  invoke<Todo>("set_todo_status", { id, status });
export const setTodoWorkSeconds = (id: number, seconds: number) =>
  invoke<Todo>("set_todo_work_seconds", { id, seconds });
export const moveTodo = (id: number, targetListId: number) =>
  invoke<Todo>("move_todo", { id, targetListId });
export const deleteTodo = (id: number) => invoke<void>("delete_todo", { id });
export const reorderTodos = (listId: number, orderedIds: number[]) =>
  invoke<void>("reorder_todos", { listId, orderedIds });

// Tags
export const listTags = () => invoke<Tag[]>("list_tags");
export const tagsForTodo = (todoId: number) =>
  invoke<Tag[]>("tags_for_todo", { todoId });
export const listTodoTags = (listId: number) =>
  invoke<TodoTag[]>("list_todo_tags", { listId });
export const addTagToTodo = (todoId: number, name: string) =>
  invoke<Tag>("add_tag_to_todo", { todoId, name });
export const removeTagFromTodo = (todoId: number, tagId: number) =>
  invoke<void>("remove_tag_from_todo", { todoId, tagId });

// Search + stats
export const searchTodos = (query: string, completed: boolean | null) =>
  invoke<TodoHit[]>("search_todos", { query, completed });
export const listAllTodos = () => invoke<TodoHit[]>("list_all_todos");
export const getStats = () => invoke<Stats>("get_stats");
export const getDailyStats = (from: string | null, to: string | null) =>
  invoke<DayStats[]>("get_daily_stats", { from, to });
export const getActivityStats = () =>
  invoke<ActivityDay[]>("get_activity_stats");
export const getDashboard = (from: string, to: string) =>
  invoke<DashboardData>("get_dashboard", { from, to });
export const getWeek = (from: string, to: string) =>
  invoke<WeekData>("get_week", { from, to });

// Hub (Sprint 75)
export const listHubPages = () => invoke<HubPage[]>("list_hub_pages");
export const createHubPage = (title: string) =>
  invoke<HubPage>("create_hub_page", { title });
export const updateHubPage = (id: number, patch: HubPagePatch) =>
  invoke<HubPage>("update_hub_page", { id, patch });
export const deleteHubPage = (id: number) =>
  invoke<void>("delete_hub_page", { id });
export const reorderHubPages = (orderedIds: number[]) =>
  invoke<void>("reorder_hub_pages", { orderedIds });
export const getHubMeta = () => invoke<HubMeta>("get_hub_meta");
export const updateHubMeta = (title: string, subtitle: string) =>
  invoke<HubMeta>("update_hub_meta", { title, subtitle });

export const getMirror = () => invoke<MirrorData>("get_mirror");

// Sidebar pin order (Sprint 49).
export type PinOrderRow = { kind: string; entityId: number; position: number };
export const getPinOrder = () => invoke<PinOrderRow[]>("get_pin_order_cmd");
export const setPinOrder = (order: { kind: string; entityId: number }[]) =>
  invoke<void>("set_pin_order_cmd", { order });

// Notes
export const listNotes = () => invoke<NoteSummary[]>("list_notes");
export const listNotesForDate = (date: string) =>
  invoke<NoteSummary[]>("list_notes_for_date", { date });
export const noteById = (id: number) => invoke<Note>("note_by_id", { id });
export const createNote = (title: string, date: string) =>
  invoke<Note>("create_note", { title, date });
export const renameNote = (id: number, title: string) =>
  invoke<Note>("rename_note", { id, title });
export const updateNoteBody = (id: number, body: string) =>
  invoke<Note>("update_note_body", { id, body });
export const deleteNote = (id: number) =>
  invoke<void>("delete_note", { id });
export const setNotePinned = (id: number, pinned: boolean) =>
  invoke<Note>("set_note_pinned", { id, pinned });
export const setNoteArchived = (id: number, archived: boolean) =>
  invoke<Note>("set_note_archived", { id, archived });


// Index doc
export const getIndexDoc = () => invoke<IndexDoc>("get_index_doc");
export const updateIndexDoc = (body: string) =>
  invoke<IndexDoc>("update_index_doc", { body });

// Feedback kanban
export const listFeedbackBoards = (includeArchived = false) =>
  invoke<FeedbackBoardSummary[]>("list_feedback_boards", { includeArchived });
export const createFeedbackBoard = (title: string) =>
  invoke<FeedbackBoard>("create_feedback_board", { title });
export const renameFeedbackBoard = (id: number, title: string) =>
  invoke<FeedbackBoard>("rename_feedback_board", { id, title });
export const setFeedbackBoardArchived = (id: number, archived: boolean) =>
  invoke<FeedbackBoard>("set_feedback_board_archived", { id, archived });
export const setFeedbackBoardPinned = (id: number, pinned: boolean) =>
  invoke<FeedbackBoard>("set_feedback_board_pinned", { id, pinned });
export const deleteFeedbackBoard = (id: number) =>
  invoke<void>("delete_feedback_board", { id });

export const listFeedbackColumns = (boardId: number) =>
  invoke<FeedbackColumn[]>("list_feedback_columns", { boardId });
export const createFeedbackColumn = (boardId: number, name: string) =>
  invoke<FeedbackColumn>("create_feedback_column", { boardId, name });
export const renameFeedbackColumn = (id: number, name: string) =>
  invoke<FeedbackColumn>("rename_feedback_column", { id, name });
export const moveFeedbackColumn = (id: number, left: boolean) =>
  invoke<FeedbackColumn[]>("move_feedback_column", { id, left });
export const deleteFeedbackColumn = (id: number) =>
  invoke<void>("delete_feedback_column", { id });

export const listFeedbackCards = (boardId: number) =>
  invoke<FeedbackCardSummary[]>("list_feedback_cards", { boardId });
export const createFeedbackCard = (
  columnId: number,
  title: string,
  description: string | null = null,
) =>
  invoke<FeedbackCard>("create_feedback_card", {
    columnId,
    title,
    description,
  });
export const updateFeedbackCard = (
  id: number,
  title: string | null,
  description: string | null,
) => invoke<FeedbackCard>("update_feedback_card", { id, title, description });
export const setFeedbackCardColor = (id: number, color: string | null) =>
  invoke<FeedbackCard>("set_feedback_card_color", { id, color });
export const setFeedbackCardTags = (id: number, tags: string) =>
  invoke<FeedbackCard>("set_feedback_card_tags", { id, tags });
export const moveFeedbackCard = (
  id: number,
  targetColumnId: number,
  targetPosition: number,
) =>
  invoke<FeedbackCard>("move_feedback_card", {
    id,
    targetColumnId,
    targetPosition,
  });
export const deleteFeedbackCard = (id: number) =>
  invoke<void>("delete_feedback_card", { id });

export const listFeedbackCardComments = (cardId: number) =>
  invoke<FeedbackCardComment[]>("list_feedback_card_comments", { cardId });
export const addFeedbackCardComment = (cardId: number, body: string) =>
  invoke<FeedbackCardComment>("add_feedback_card_comment", { cardId, body });
export const deleteFeedbackCardComment = (id: number) =>
  invoke<void>("delete_feedback_card_comment", { id });

// Activity
export const getWeeklyActivity = (
  from: string | null = null,
  to: string | null = null,
) => invoke<WeeklyActivity[]>("get_weekly_activity", { from, to });

// Images
export async function saveImageFile(file: File): Promise<string> {
  const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
  const fromName = file.name.includes(".") ? file.name.split(".").pop() ?? "" : "";
  const fromType = file.type.startsWith("image/") ? file.type.slice(6) : "";
  const extension = (fromName || fromType || "png").toLowerCase();
  const path = await invoke<string>("save_image", { bytes, extension });
  return convertFileSrc(path);
}

// Export
export const exportListMd = (id: number) =>
  invoke<string>("export_list_md", { id });
export const exportRangeMd = (from: string | null, to: string | null) =>
  invoke<string>("export_range_md", { from, to });
export const saveTextFile = (path: string, content: string) =>
  invoke<void>("save_text_file", { path, content });
export const saveBinaryFile = (path: string, bytes: number[]) =>
  invoke<void>("save_binary_file", { path, bytes });
export const readBinaryFile = (path: string) =>
  invoke<number[]>("read_binary_file", { path });
// Copy raw PNG bytes to the OS clipboard via the native clipboard (WKWebView
// blocks navigator.clipboard.write for images).
export const copyImageToClipboard = (bytes: number[]) =>
  invoke<void>("copy_image_to_clipboard", { bytes });

// Blueprints (Sprint 22)
export type BlueprintNodeKind =
  | "card"
  | "text"
  | "comment"
  | "title"
  | "frame";

export type Blueprint = {
  id: number;
  title: string;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BlueprintSummary = {
  id: number;
  title: string;
  pinned: boolean;
  archived: boolean;
  nodeCount: number;
  updatedAt: string;
};

export type BlueprintNode = {
  id: number;
  blueprintId: number;
  kind: BlueprintNodeKind;
  title: string;
  description: string;
  color: string | null;
  content: string | null;
  imageUrl: string | null;
  x: number;
  y: number;
  width: number | null;
  height: number | null;
  createdAt: string;
  updatedAt: string;
};

export type BlueprintEdge = {
  id: number;
  blueprintId: number;
  sourceId: number;
  targetId: number;
  sourceHandle: string | null;
  targetHandle: string | null;
  label: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BlueprintState = {
  blueprint: Blueprint;
  nodes: BlueprintNode[];
  edges: BlueprintEdge[];
};

export const listBlueprints = () =>
  invoke<BlueprintSummary[]>("list_blueprints");
export const createBlueprint = (title: string) =>
  invoke<Blueprint>("create_blueprint", { title });
export const renameBlueprint = (id: number, title: string) =>
  invoke<Blueprint>("rename_blueprint", { id, title });
export const setBlueprintPinned = (id: number, pinned: boolean) =>
  invoke<Blueprint>("set_blueprint_pinned", { id, pinned });
export const setBlueprintArchived = (id: number, archived: boolean) =>
  invoke<Blueprint>("set_blueprint_archived", { id, archived });
export const deleteBlueprint = (id: number) =>
  invoke<void>("delete_blueprint", { id });
export const getBlueprint = (id: number) =>
  invoke<BlueprintState>("get_blueprint", { id });

export const addBlueprintCard = (
  blueprintId: number,
  title: string,
  x: number,
  y: number,
) => invoke<BlueprintNode>("add_blueprint_card", { blueprintId, title, x, y });
export const addBlueprintImageCard = (
  blueprintId: number,
  imageUrl: string,
  x: number,
  y: number,
  width: number | null,
) =>
  invoke<BlueprintNode>("add_blueprint_image_card", {
    blueprintId,
    imageUrl,
    x,
    y,
    width,
  });
export const addBlueprintFrame = (
  blueprintId: number,
  x: number,
  y: number,
  width: number,
  height: number,
) =>
  invoke<BlueprintNode>("add_blueprint_frame", {
    blueprintId,
    x,
    y,
    width,
    height,
  });
export const addBlueprintDecorative = (
  blueprintId: number,
  kind: "text" | "comment" | "title",
  content: string,
  x: number,
  y: number,
) =>
  invoke<BlueprintNode>("add_blueprint_decorative", {
    blueprintId,
    kind,
    content,
    x,
    y,
  });
export const updateBlueprintCard = (
  id: number,
  title: string | null,
  description: string | null,
) => invoke<BlueprintNode>("update_blueprint_card", { id, title, description });
export const setBlueprintCardColor = (id: number, color: string | null) =>
  invoke<BlueprintNode>("set_blueprint_card_color", { id, color });
export const updateBlueprintNodeContent = (id: number, content: string) =>
  invoke<BlueprintNode>("update_blueprint_node_content", { id, content });
export const moveBlueprintNode = (id: number, x: number, y: number) =>
  invoke<BlueprintNode>("move_blueprint_node", { id, x, y });
export const resizeBlueprintNode = (id: number, width: number, height: number) =>
  invoke<BlueprintNode>("resize_blueprint_node", { id, width, height });
export const removeBlueprintNode = (id: number) =>
  invoke<void>("remove_blueprint_node", { id });
export const addBlueprintEdge = (
  blueprintId: number,
  sourceId: number,
  targetId: number,
  sourceHandle: string | null,
  targetHandle: string | null,
) =>
  invoke<BlueprintEdge>("add_blueprint_edge", {
    blueprintId,
    sourceId,
    targetId,
    sourceHandle,
    targetHandle,
  });
export const updateBlueprintEdgeLabel = (id: number, label: string | null) =>
  invoke<BlueprintEdge>("update_blueprint_edge_label", { id, label });
export const removeBlueprintEdge = (id: number) =>
  invoke<void>("remove_blueprint_edge", { id });

// Flashcards (Sprint 20)
export type FlashcardCategory = {
  id: number;
  name: string;
  color: string | null;
  icon: string | null;
  position: number;
  createdAt: string;
};

export type Flashcard = {
  id: number;
  title: string;
  categoryId: number | null;
  body: string;
  imageUrl: string | null;
  emoji: string | null;
  color: string | null;
  position: number;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export const listFlashcardCategories = () =>
  invoke<FlashcardCategory[]>("list_flashcard_categories");
export const createFlashcardCategory = (
  name: string,
  color: string | null = null,
  icon: string | null = null,
) => invoke<FlashcardCategory>("create_flashcard_category", { name, color, icon });
export const updateFlashcardCategory = (
  id: number,
  name: string | null,
  color: string | null,
  icon: string | null,
) =>
  invoke<FlashcardCategory>("update_flashcard_category", {
    id,
    name,
    color,
    icon,
  });
export const deleteFlashcardCategory = (id: number) =>
  invoke<void>("delete_flashcard_category", { id });

export const listFlashcards = () => invoke<Flashcard[]>("list_flashcards");
export const flashcardById = (id: number) =>
  invoke<Flashcard>("flashcard_by_id", { id });
export const createFlashcard = (title: string) =>
  invoke<Flashcard>("create_flashcard", { title });
export const updateFlashcard = (
  id: number,
  title: string | null,
  body: string | null,
) => invoke<Flashcard>("update_flashcard", { id, title, body });
export const setFlashcardCategory = (id: number, categoryId: number | null) =>
  invoke<Flashcard>("set_flashcard_category", { id, categoryId });
export const setFlashcardColor = (id: number, color: string | null) =>
  invoke<Flashcard>("set_flashcard_color", { id, color });
export const setFlashcardEmoji = (id: number, emoji: string | null) =>
  invoke<Flashcard>("set_flashcard_emoji", { id, emoji });
export const setFlashcardImage = (id: number, imageUrl: string | null) =>
  invoke<Flashcard>("set_flashcard_image", { id, imageUrl });
export const setFlashcardPinned = (id: number, pinned: boolean) =>
  invoke<Flashcard>("set_flashcard_pinned", { id, pinned });
export const setFlashcardArchived = (id: number, archived: boolean) =>
  invoke<Flashcard>("set_flashcard_archived", { id, archived });
export const moveFlashcard = (id: number, targetPosition: number) =>
  invoke<Flashcard>("move_flashcard", { id, targetPosition });
export const deleteFlashcard = (id: number) =>
  invoke<void>("delete_flashcard", { id });

// Passwords vault (Sprint 41)
export type VaultStatus = { initialized: boolean; unlocked: boolean };
export type SecretMeta = { id: number; title: string };

export const vaultStatus = () => invoke<VaultStatus>("vault_status");
export const vaultSetup = (password: string) =>
  invoke<void>("vault_setup", { password });
export const vaultUnlock = (password: string) =>
  invoke<boolean>("vault_unlock", { password });
export const vaultLock = () => invoke<void>("vault_lock");
export const listSecrets = () => invoke<SecretMeta[]>("list_secrets");
export const addSecret = (title: string, password: string) =>
  invoke<SecretMeta>("add_secret", { title, password });
export const updateSecret = (
  id: number,
  title: string | null,
  password: string | null,
) => invoke<SecretMeta>("update_secret", { id, title, password });
export const revealSecret = (id: number) =>
  invoke<string>("reveal_secret", { id });
export const deleteSecret = (id: number) =>
  invoke<void>("delete_secret", { id });

// Camera check-ins (Sprint 42)
export type Checkin = {
  id: number;
  listId: number | null;
  path: string;
  createdAt: string;
};

// Save raw image bytes and get back the absolute file PATH (checkins store the
// path; the gallery converts it to an asset URL with checkinSrc).
export const saveImageBytes = (bytes: number[], extension: string) =>
  invoke<string>("save_image", { bytes, extension });
export const checkinSrc = (path: string) => convertFileSrc(path);
export const addCheckin = (path: string, listId: number | null) =>
  invoke<Checkin>("add_checkin", { path, listId });
export const listCheckins = () => invoke<Checkin[]>("list_checkins");
export const deleteCheckin = (id: number) =>
  invoke<void>("delete_checkin", { id });

// Voice notes (Sprint 66) — audio recorded per list. Bytes are saved via
// saveImageBytes (it just writes bytes); voiceNoteSrc turns the path into an
// asset URL for an <audio> element.
export type VoiceNote = {
  id: number;
  listId: number | null;
  path: string;
  durationMs: number;
  createdAt: string;
  playedAt: string | null; // Sprint 77 — null = unheard
};
export const voiceNoteSrc = (path: string) => convertFileSrc(path);
export const addVoiceNote = (
  path: string,
  listId: number | null,
  durationMs: number,
) => invoke<VoiceNote>("add_voice_note", { path, listId, durationMs });
export const listVoiceNotes = () => invoke<VoiceNote[]>("list_voice_notes");
export const deleteVoiceNote = (id: number) =>
  invoke<void>("delete_voice_note", { id });
export const markVoiceNotePlayed = (id: number) =>
  invoke<VoiceNote>("mark_voice_note_played", { id });

// Storyboards (Sprint 43)
export type StoryboardNodeKind = "box" | "icon" | "header" | "comment";
export type Storyboard = {
  id: number;
  title: string;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};
export type StoryboardSummary = {
  id: number;
  title: string;
  pinned: boolean;
  archived: boolean;
  pageCount: number;
  updatedAt: string;
};
export type StoryboardPage = {
  id: number;
  storyboardId: number;
  position: number;
  note: string;
  createdAt: string;
  updatedAt: string;
};
export type StoryboardNode = {
  id: number;
  pageId: number;
  kind: StoryboardNodeKind;
  label: string;
  icon: string | null;
  color: string | null;
  content: string | null;
  x: number;
  y: number;
  width: number | null;
  height: number | null;
  createdAt: string;
  updatedAt: string;
};
export type StoryboardEdge = {
  id: number;
  pageId: number;
  sourceId: number;
  targetId: number;
  sourceHandle: string | null;
  targetHandle: string | null;
  label: string | null;
  createdAt: string;
  updatedAt: string;
};
export type StoryboardState = {
  storyboard: Storyboard;
  pages: StoryboardPage[];
  nodes: StoryboardNode[];
  edges: StoryboardEdge[];
};

export const listStoryboards = () =>
  invoke<StoryboardSummary[]>("list_storyboards");
export const createStoryboard = (title: string) =>
  invoke<Storyboard>("create_storyboard", { title });
export const getStoryboard = (id: number) =>
  invoke<StoryboardState>("get_storyboard", { id });
export const renameStoryboard = (id: number, title: string) =>
  invoke<Storyboard>("rename_storyboard", { id, title });
export const setStoryboardPinned = (id: number, pinned: boolean) =>
  invoke<Storyboard>("set_storyboard_pinned", { id, pinned });
export const setStoryboardArchived = (id: number, archived: boolean) =>
  invoke<Storyboard>("set_storyboard_archived", { id, archived });
export const deleteStoryboard = (id: number) =>
  invoke<void>("delete_storyboard", { id });
export const addStoryboardPage = (storyboardId: number) =>
  invoke<StoryboardPage>("add_storyboard_page", { storyboardId });
export const deleteStoryboardPage = (pageId: number) =>
  invoke<void>("delete_storyboard_page", { pageId });
export const updateStoryboardPageNote = (pageId: number, note: string) =>
  invoke<StoryboardPage>("update_storyboard_page_note", { pageId, note });
export const reorderStoryboardPages = (
  storyboardId: number,
  orderedIds: number[],
) => invoke<void>("reorder_storyboard_pages", { storyboardId, orderedIds });
export const addStoryboardBox = (
  pageId: number,
  label: string,
  x: number,
  y: number,
) => invoke<StoryboardNode>("add_storyboard_box", { pageId, label, x, y });
export const addStoryboardIcon = (
  pageId: number,
  icon: string,
  label: string,
  x: number,
  y: number,
) =>
  invoke<StoryboardNode>("add_storyboard_icon", { pageId, icon, label, x, y });
export const addStoryboardHeader = (
  pageId: number,
  content: string,
  x: number,
  y: number,
) => invoke<StoryboardNode>("add_storyboard_header", { pageId, content, x, y });
export const addStoryboardComment = (
  pageId: number,
  content: string,
  x: number,
  y: number,
) =>
  invoke<StoryboardNode>("add_storyboard_comment", { pageId, content, x, y });
export const updateStoryboardNodeLabel = (id: number, label: string) =>
  invoke<StoryboardNode>("update_storyboard_node_label", { id, label });
export const updateStoryboardNodeContent = (id: number, content: string) =>
  invoke<StoryboardNode>("update_storyboard_node_content", { id, content });
export const setStoryboardNodeIcon = (id: number, icon: string | null) =>
  invoke<StoryboardNode>("set_storyboard_node_icon", { id, icon });
export const setStoryboardNodeColor = (id: number, color: string | null) =>
  invoke<StoryboardNode>("set_storyboard_node_color", { id, color });
export const moveStoryboardNode = (id: number, x: number, y: number) =>
  invoke<StoryboardNode>("move_storyboard_node", { id, x, y });
export const resizeStoryboardNode = (
  id: number,
  width: number,
  height: number,
) => invoke<StoryboardNode>("resize_storyboard_node", { id, width, height });
export const removeStoryboardNode = (id: number) =>
  invoke<void>("remove_storyboard_node", { id });
export const addStoryboardEdge = (
  pageId: number,
  sourceId: number,
  targetId: number,
  sourceHandle: string | null,
  targetHandle: string | null,
) =>
  invoke<StoryboardEdge>("add_storyboard_edge", {
    pageId,
    sourceId,
    targetId,
    sourceHandle,
    targetHandle,
  });
export const updateStoryboardEdgeLabel = (id: number, label: string | null) =>
  invoke<StoryboardEdge>("update_storyboard_edge_label", { id, label });
export const removeStoryboardEdge = (id: number) =>
  invoke<void>("remove_storyboard_edge", { id });
