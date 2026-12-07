// Projects (Sprint 83): group tasks, notes, blueprints and boards. One project
// per item: a nullable `project_id` on each entity table (migration 0037). The
// links are read in one query (`list_project_links`) and set one at a time
// (`set_item_project`); setting a project never touches the item's
// `updated_at`, so filing doesn't reorder the Library.

use crate::commands::AppState;
use crate::db::models::{Project, ProjectLink, ProjectPatch, TaskRow};
use crate::error::{AppError, AppResult};
use sqlx::SqlitePool;
use tauri::State;

/// New projects take the first colour of this palette that no project uses yet.
pub const PALETTE: &[&str] = &[
    "#0d9488", "#0284c7", "#7c3aed", "#d97706", "#db2777", "#16a34a", "#e11d48", "#4f46e5",
    "#ca8a04", "#0891b2",
];

const STATUSES: &[&str] = &["active", "paused", "done"];

/// The table behind an item kind. Unknown kinds are rejected (never
/// interpolated into SQL).
fn table_for(kind: &str) -> AppResult<&'static str> {
    match kind {
        "task" => Ok("todos"),
        "note" => Ok("notes"),
        "blueprint" => Ok("blueprints"),
        "board" => Ok("feedback_boards"),
        _ => Err(AppError::BadInput(format!("unknown item kind {kind}"))),
    }
}

pub(crate) async fn list(pool: &SqlitePool) -> AppResult<Vec<Project>> {
    sqlx::query_as::<_, Project>("SELECT * FROM projects ORDER BY lower(name) ASC, id ASC")
        .fetch_all(pool)
        .await
        .map_err(Into::into)
}

pub(crate) async fn create(pool: &SqlitePool, name: &str) -> AppResult<Project> {
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::BadInput("project name cannot be empty".into()));
    }
    let used: Vec<String> = sqlx::query_scalar("SELECT color FROM projects")
        .fetch_all(pool)
        .await?;
    let color = PALETTE
        .iter()
        .find(|c| !used.iter().any(|u| u == *c))
        .copied()
        .unwrap_or(PALETTE[used.len() % PALETTE.len()]);
    sqlx::query_as::<_, Project>(
        "INSERT INTO projects (name, color) VALUES (?1, ?2) RETURNING *",
    )
    .bind(name)
    .bind(color)
    .fetch_one(pool)
    .await
    .map_err(Into::into)
}

pub(crate) async fn update(pool: &SqlitePool, id: i64, patch: &ProjectPatch) -> AppResult<Project> {
    if let Some(n) = &patch.name {
        if n.trim().is_empty() {
            return Err(AppError::BadInput("project name cannot be empty".into()));
        }
    }
    if let Some(s) = &patch.status {
        if !STATUSES.contains(&s.as_str()) {
            return Err(AppError::BadInput(format!("unknown project status {s}")));
        }
    }
    sqlx::query_as::<_, Project>(
        "UPDATE projects SET
             name   = COALESCE(?1, name),
             color  = COALESCE(?2, color),
             status = COALESCE(?3, status),
             brief  = COALESCE(?4, brief),
             pinned = COALESCE(?5, pinned),
             updated_at = datetime('now')
           WHERE id = ?6
       RETURNING *",
    )
    .bind(patch.name.as_deref().map(str::trim))
    .bind(patch.color.as_deref())
    .bind(patch.status.as_deref())
    .bind(patch.brief.as_deref())
    .bind(patch.pinned)
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("project {id}")))
}

/// Deletes the project; its items stay, with no project (ON DELETE SET NULL).
pub(crate) async fn delete(pool: &SqlitePool, id: i64) -> AppResult<()> {
    let res = sqlx::query("DELETE FROM projects WHERE id = ?1")
        .bind(id)
        .execute(pool)
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("project {id}")));
    }
    Ok(())
}

/// Every filed item, in one query.
pub(crate) async fn links(pool: &SqlitePool) -> AppResult<Vec<ProjectLink>> {
    sqlx::query_as::<_, ProjectLink>(
        "SELECT 'task' AS kind, id AS entity_id, project_id FROM todos WHERE project_id IS NOT NULL
         UNION ALL
         SELECT 'note', id, project_id FROM notes WHERE project_id IS NOT NULL
         UNION ALL
         SELECT 'blueprint', id, project_id FROM blueprints WHERE project_id IS NOT NULL
         UNION ALL
         SELECT 'board', id, project_id FROM feedback_boards WHERE project_id IS NOT NULL",
    )
    .fetch_all(pool)
    .await
    .map_err(Into::into)
}

/// File an item under a project, or take it out (`None`).
pub(crate) async fn set_item(
    pool: &SqlitePool,
    kind: &str,
    entity_id: i64,
    project_id: Option<i64>,
) -> AppResult<()> {
    let table = table_for(kind)?;
    let res = sqlx::query(&format!("UPDATE {table} SET project_id = ?1 WHERE id = ?2"))
        .bind(project_id)
        .bind(entity_id)
        .execute(pool)
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("{kind} {entity_id}")));
    }
    Ok(())
}

/// Every task on any non-archived list (daily or backlog), newest list first;
/// backlog tasks sort by their creation date.
pub(crate) async fn tasks(pool: &SqlitePool) -> AppResult<Vec<TaskRow>> {
    sqlx::query_as::<_, TaskRow>(
        "SELECT td.id, td.text, td.status, td.work_seconds, td.created_at, td.completed_at,
                l.date AS list_date, l.is_backlog,
                (td.notes IS NOT NULL AND trim(td.notes) <> '') AS has_notes,
                td.project_id
           FROM todos td
           JOIN lists l ON l.id = td.list_id
          WHERE l.archived = 0
          ORDER BY CASE WHEN l.is_backlog = 1 THEN substr(td.created_at, 1, 10) ELSE l.date END DESC,
                   td.id DESC",
    )
    .fetch_all(pool)
    .await
    .map_err(Into::into)
}

#[tauri::command]
pub async fn list_projects(state: State<'_, AppState>) -> AppResult<Vec<Project>> {
    list(&state.pool).await
}

#[tauri::command]
pub async fn create_project(state: State<'_, AppState>, name: String) -> AppResult<Project> {
    create(&state.pool, &name).await
}

#[tauri::command]
pub async fn update_project(
    state: State<'_, AppState>,
    id: i64,
    patch: ProjectPatch,
) -> AppResult<Project> {
    update(&state.pool, id, &patch).await
}

#[tauri::command]
pub async fn delete_project(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    delete(&state.pool, id).await
}

#[tauri::command]
pub async fn list_project_links(state: State<'_, AppState>) -> AppResult<Vec<ProjectLink>> {
    links(&state.pool).await
}

#[tauri::command]
pub async fn set_item_project(
    state: State<'_, AppState>,
    kind: String,
    entity_id: i64,
    project_id: Option<i64>,
) -> AppResult<()> {
    set_item(&state.pool, &kind, entity_id, project_id).await
}

#[tauri::command]
pub async fn list_task_rows(state: State<'_, AppState>) -> AppResult<Vec<TaskRow>> {
    tasks(&state.pool).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::{lists, notes, todos};
    use crate::db::test_pool;

    #[tokio::test]
    async fn create_assigns_distinct_colours_and_validates() {
        let pool = test_pool().await;
        let a = create(&pool, "  Weather ").await.unwrap();
        let b = create(&pool, "AMS Pipeline").await.unwrap();
        assert_eq!(a.name, "Weather");
        assert_eq!(a.status, "active");
        assert_ne!(a.color, b.color);
        assert!(create(&pool, "   ").await.is_err());

        let patch = ProjectPatch { status: Some("paused".into()), brief: Some("why".into()), ..Default::default() };
        let a2 = update(&pool, a.id, &patch).await.unwrap();
        assert_eq!(a2.status, "paused");
        assert_eq!(a2.brief, "why");
        assert!(!a2.pinned);
        let pin = ProjectPatch { pinned: Some(true), ..Default::default() };
        assert!(update(&pool, a.id, &pin).await.unwrap().pinned);
        let bad = ProjectPatch { status: Some("nope".into()), ..Default::default() };
        assert!(update(&pool, a.id, &bad).await.is_err());
        // names sort case-insensitively
        let names: Vec<String> = list(&pool).await.unwrap().into_iter().map(|p| p.name).collect();
        assert_eq!(names, vec!["AMS Pipeline", "Weather"]);
    }

    #[tokio::test]
    async fn items_link_and_unlink_and_survive_project_delete() {
        let pool = test_pool().await;
        let p = create(&pool, "Weather").await.unwrap();
        let l = lists::create(&pool, "Mon", "2026-05-11").await.unwrap();
        let t = todos::create(&pool, l.id, "check alerts").await.unwrap();
        let n = notes::create(&pool, "Weather notes", "").await.unwrap();

        set_item(&pool, "task", t.id, Some(p.id)).await.unwrap();
        set_item(&pool, "note", n.id, Some(p.id)).await.unwrap();
        let ls = links(&pool).await.unwrap();
        assert_eq!(ls.len(), 2);
        assert!(ls.iter().any(|x| x.kind == "task" && x.entity_id == t.id && x.project_id == p.id));

        let rows = tasks(&pool).await.unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].project_id, Some(p.id));

        // unknown kinds and missing items are rejected
        assert!(set_item(&pool, "list", l.id, Some(p.id)).await.is_err());
        assert!(set_item(&pool, "note", 9999, Some(p.id)).await.is_err());

        set_item(&pool, "note", n.id, None).await.unwrap();
        assert_eq!(links(&pool).await.unwrap().len(), 1);

        // deleting the project keeps the task, unfiled
        delete(&pool, p.id).await.unwrap();
        assert!(links(&pool).await.unwrap().is_empty());
        assert_eq!(tasks(&pool).await.unwrap()[0].project_id, None);
    }
}
