use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct List {
    pub id: i64,
    pub title: String,
    pub date: String,
    pub archived: bool,
    pub pinned: bool,
    #[serde(default)]
    pub is_backlog: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct ListSummary {
    pub id: i64,
    pub title: String,
    pub date: String,
    pub archived: bool,
    pub pinned: bool,
    pub total: i64,
    pub done: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Todo {
    pub id: i64,
    pub list_id: i64,
    pub text: String,
    pub notes: Option<String>,
    pub completed: bool,
    pub position: i64,
    pub created_at: String,
    pub updated_at: String,
    // Sprint 69: tri-state workflow + work-time tracking.
    // `status` is one of open | wip | done; `completed` mirrors status='done'.
    pub status: String,
    pub work_seconds: i64,
    pub wip_started_at: Option<String>,
    pub completed_at: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct TodoPatch {
    pub text: Option<String>,
    pub notes: Option<String>,
    pub completed: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub id: i64,
    pub name: String,
    // Auto-assigned from a palette on creation (Sprint 69). NULL for tags that
    // predate the column; the frontend colors those deterministically by id.
    pub color: Option<String>,
}

// One (todo, tag) link row for a whole list — lets the list view render tag
// badges without an N+1 query per task (Sprint 69).
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct TodoTag {
    pub todo_id: i64,
    pub id: i64,
    pub name: String,
    pub color: Option<String>,
}

// One task for The Ledger (Sprint 81, replaced the Dashboard): every daily-list
// task plus finished backlog tasks. `list_date` is '' for the backlog.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct LedgerTask {
    pub id: i64,
    pub text: String,
    pub status: String,
    pub work_seconds: i64,
    pub created_at: String,
    pub completed_at: Option<String>,
    pub list_date: String,
    pub has_notes: bool,
}

// The Ledger payload: all tasks + their tag links (grouped client-side).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerData {
    pub tasks: Vec<LedgerTask>,
    pub tags: Vec<TodoTag>,
}

// The Hub (Sprint 75) — a tabbed knowledge index. Each hub page is one tab; a
// unique entity separate from notes.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct HubPage {
    pub id: i64,
    pub title: String,
    pub body: String,
    pub position: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HubPagePatch {
    pub title: Option<String>,
    pub body: Option<String>,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct HubMeta {
    pub title: String,
    pub subtitle: String,
}

// Week planner (Sprint 74): the weekday lists in range + the backlog, their
// todos, and tag links — grouped client-side by list id.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct WeekListInfo {
    pub id: i64,
    pub date: String,
    pub title: String,
    pub is_backlog: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeekData {
    pub lists: Vec<WeekListInfo>,
    pub todos: Vec<Todo>,
    pub tags: Vec<TodoTag>,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct TodoHit {
    pub id: i64,
    pub list_id: i64,
    pub list_title: String,
    pub list_date: String,
    pub text: String,
    pub completed: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub total_lists: i64,
    pub total_todos: i64,
    pub streak: i64,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct DayStats {
    pub date: String,
    pub total: i64,
    pub done: i64,
}

// Camera check-in (Sprint 42): a webcam GIF snapped when a today's list is
// created. `path` is the absolute GIF file path; `list_id` may be null.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Checkin {
    pub id: i64,
    pub list_id: Option<i64>,
    pub path: String,
    pub created_at: String,
}

// Voice note (Sprint 66): an audio note recorded per todo list. `path` is the
// absolute audio file path; `list_id` may be null (list deleted). Mirrors Checkin.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct VoiceNote {
    pub id: i64,
    pub list_id: Option<i64>,
    pub path: String,
    pub duration_ms: i64,
    pub created_at: String,
    /// First time the note was played (Sprint 77); None = unheard.
    pub played_at: Option<String>,
}

// Passwords vault (Sprint 41). `SecretMeta` is the safe listing shape — id +
// plaintext title only, never the password. `VaultStatus` drives the UI gate.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct SecretMeta {
    pub id: i64,
    pub title: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub initialized: bool,
    pub unlocked: bool,
}

// Combined per-day activity for the contribution graph: completed todos +
// notes / articles / blueprints created that day.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct ActivityDay {
    pub date: String,
    pub count: i64,
}

// Persisted sidebar pin order (Sprint 49). `PinKey` is the input shape the
// frontend sends (an ordered list); `PinOrder` is what we return.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct PinOrder {
    pub kind: String,
    pub entity_id: i64,
    pub position: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PinKey {
    pub kind: String,
    pub entity_id: i64,
}

// "The Mirror" (Sprint 46): a data-portrait of the whole corpus. Each
// artifact is a point with a type-native `mass` (the frontend log-normalises
// across all points for its orb radius); lists form the terrain.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MirrorPoint {
    pub kind: String, // note | blueprint | board | voice
    pub id: i64,
    pub title: String,
    pub created_at: String,
    pub mass: i64,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct MirrorList {
    pub id: i64,
    pub date: String,
    pub tasks: i64,
    pub done: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MirrorData {
    pub points: Vec<MirrorPoint>,
    pub lists: Vec<MirrorList>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: i64,
    pub title: String,
    pub date: String,
    pub body: String,
    pub pinned: bool,
    pub archived: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct NoteSummary {
    pub id: i64,
    pub title: String,
    pub date: String,
    pub pinned: bool,
    pub archived: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct IndexDoc {
    pub body: String,
    pub updated_at: String,
}


#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Blueprint {
    pub id: i64,
    pub title: String,
    pub pinned: bool,
    pub archived: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct BlueprintSummary {
    pub id: i64,
    pub title: String,
    pub pinned: bool,
    pub archived: bool,
    pub node_count: i64,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct BlueprintNode {
    pub id: i64,
    pub blueprint_id: i64,
    pub kind: String,
    pub title: String,
    pub description: String,
    pub color: Option<String>,
    pub content: Option<String>,
    pub image_url: Option<String>,
    pub x: f64,
    pub y: f64,
    pub width: Option<f64>,
    pub height: Option<f64>,
    // Sprint 86 (migration 0039): card variants. A card with `shape` draws as
    // that shape, with `icon` (even '') as an icon node, with `ref_kind` as a
    // link to another item.
    pub shape: Option<String>,
    pub icon: Option<String>,
    pub ref_kind: Option<String>,
    pub ref_id: Option<i64>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct BlueprintEdge {
    pub id: i64,
    pub blueprint_id: i64,
    pub source_id: i64,
    pub target_id: i64,
    pub source_handle: Option<String>,
    pub target_handle: Option<String>,
    pub label: Option<String>,
    // Sprint 86: presenter step number + line style (NULL = animated dashes).
    pub step: Option<i64>,
    pub style: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlueprintState {
    pub blueprint: Blueprint,
    pub nodes: Vec<BlueprintNode>,
    pub edges: Vec<BlueprintEdge>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct FeedbackBoard {
    pub id: i64,
    pub title: String,
    pub archived: bool,
    pub pinned: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct FeedbackBoardSummary {
    pub id: i64,
    pub title: String,
    pub archived: bool,
    pub pinned: bool,
    pub card_count: i64,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct FeedbackColumn {
    pub id: i64,
    pub board_id: i64,
    pub name: String,
    pub position: i64,
    pub created_at: String,
    // Sprint 86 (migration 0040)
    pub color: Option<String>,
    pub icon: Option<String>,
    pub collapsed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct FeedbackCard {
    pub id: i64,
    pub board_id: i64,
    pub column_id: i64,
    pub title: String,
    pub description: String,
    pub color: Option<String>,
    pub tags: String,
    pub position: i64,
    pub created_at: String,
    pub updated_at: String,
    // Sprint 86 (migration 0040): an emoji shown before the title.
    pub icon: Option<String>,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct FeedbackCardSummary {
    pub id: i64,
    pub board_id: i64,
    pub column_id: i64,
    pub title: String,
    pub description: String,
    pub color: Option<String>,
    pub tags: String,
    pub icon: Option<String>,
    pub position: i64,
    pub comment_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct FeedbackCardComment {
    pub id: i64,
    pub card_id: i64,
    pub body: String,
    pub created_at: String,
}


// The Atlas (Sprint 80): a hexagon map of notes, blueprints and boards.
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct AtlasCell {
    pub kind: String,
    pub entity_id: i64,
    pub col: i64,
    pub row: i64,
    pub group_id: Option<i64>,
    pub highlighted: bool,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct AtlasGroup {
    pub id: i64,
    pub name: String,
    pub color: String,
    pub position: i64,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct AtlasText {
    pub id: i64,
    pub kind: String,
    pub x: f64,
    pub y: f64,
    pub text: String,
    pub size: Option<f64>,
}

#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct AtlasMeta {
    pub hl_color: String,
    pub active_group_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AtlasData {
    pub cells: Vec<AtlasCell>,
    pub groups: Vec<AtlasGroup>,
    pub texts: Vec<AtlasText>,
    pub meta: AtlasMeta,
}

// ---------- Projects (Sprint 83) ----------

// A project groups work. Tasks, notes, blueprints and boards each carry an
// optional `project_id` (one project per item).
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: i64,
    pub name: String,
    pub color: String,
    pub status: String,
    pub brief: String,
    pub created_at: String,
    pub updated_at: String,
    pub pinned: bool,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPatch {
    pub name: Option<String>,
    pub color: Option<String>,
    pub status: Option<String>,
    pub brief: Option<String>,
    pub pinned: Option<bool>,
}

// One filed item: `kind` is task | note | blueprint | board.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct ProjectLink {
    pub kind: String,
    pub entity_id: i64,
    pub project_id: i64,
}

// A row of the Library's "Every task" list and a project's work list: every
// task on any list (daily or backlog), newest list first.
#[derive(Debug, Clone, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct TaskRow {
    pub id: i64,
    pub text: String,
    pub status: String,
    pub work_seconds: i64,
    pub created_at: String,
    pub completed_at: Option<String>,
    pub list_date: String,
    pub is_backlog: bool,
    pub has_notes: bool,
    pub project_id: Option<i64>,
}
