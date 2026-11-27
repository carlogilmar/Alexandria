//! The Atlas (Sprint 80): a hexagon map of notes, blueprints and boards.
//! Cells sit on a pointy-top honeycomb (`col`, `row`, odd rows shifted right —
//! the geometry lives in the frontend's `$lib/atlas/hexgrid.ts`). Unplaced
//! entities are not stored: "to place" = every entity minus the placed ones.

use crate::commands::AppState;
use crate::db::models::{AtlasCell, AtlasData, AtlasGroup, AtlasMeta, AtlasText};
use crate::error::{AppError, AppResult};
use sqlx::SqlitePool;
use tauri::State;

const KINDS: [&str; 3] = ["note", "blueprint", "board"];
const TEXT_KINDS: [&str; 3] = ["h1", "h2", "note"];

fn check_kind(kind: &str) -> AppResult<()> {
    if KINDS.contains(&kind) {
        Ok(())
    } else {
        Err(AppError::BadInput(format!("unknown atlas kind {kind}")))
    }
}

/// Drop cells whose entity no longer exists (a cell can't FK three tables).
async fn prune_orphans(pool: &SqlitePool) -> AppResult<()> {
    sqlx::query(
        "DELETE FROM atlas_cells WHERE
            (kind = 'note'      AND entity_id NOT IN (SELECT id FROM notes))
         OR (kind = 'blueprint' AND entity_id NOT IN (SELECT id FROM blueprints))
         OR (kind = 'board'     AND entity_id NOT IN (SELECT id FROM feedback_boards))",
    )
    .execute(pool)
    .await?;
    Ok(())
}

/// Called from the note / blueprint / board delete paths.
pub(crate) async fn forget_entity(pool: &SqlitePool, kind: &str, entity_id: i64) -> AppResult<()> {
    sqlx::query("DELETE FROM atlas_cells WHERE kind = ?1 AND entity_id = ?2")
        .bind(kind)
        .bind(entity_id)
        .execute(pool)
        .await?;
    Ok(())
}

pub(crate) async fn get(pool: &SqlitePool) -> AppResult<AtlasData> {
    prune_orphans(pool).await?;
    let cells = sqlx::query_as::<_, AtlasCell>(
        "SELECT kind, entity_id, col, row, group_id, highlighted FROM atlas_cells ORDER BY row, col",
    )
    .fetch_all(pool)
    .await?;
    let groups = sqlx::query_as::<_, AtlasGroup>(
        "SELECT id, name, color, position FROM atlas_groups ORDER BY position, id",
    )
    .fetch_all(pool)
    .await?;
    let texts = sqlx::query_as::<_, AtlasText>("SELECT id, kind, x, y, text, size FROM atlas_texts ORDER BY id")
        .fetch_all(pool)
        .await?;
    let meta = sqlx::query_as::<_, AtlasMeta>("SELECT hl_color, active_group_id FROM atlas_meta WHERE id = 1")
        .fetch_one(pool)
        .await?;
    Ok(AtlasData { cells, groups, texts, meta })
}

/// Upsert a batch of cells in one transaction. Rows in the batch are parked at
/// temporary coordinates first, so swaps and whole-cluster moves never trip the
/// one-entity-per-cell index; a clash with a cell OUTSIDE the batch fails the
/// whole transaction.
pub(crate) async fn save_cells(pool: &SqlitePool, cells: &[AtlasCell]) -> AppResult<()> {
    for c in cells {
        check_kind(&c.kind)?;
    }
    let mut tx = pool.begin().await?;
    for (i, c) in cells.iter().enumerate() {
        sqlx::query("UPDATE atlas_cells SET col = 0, row = ?1 WHERE kind = ?2 AND entity_id = ?3")
            .bind(-1_000_000_000_i64 - i as i64)
            .bind(&c.kind)
            .bind(c.entity_id)
            .execute(&mut *tx)
            .await?;
    }
    for c in cells {
        sqlx::query(
            "INSERT INTO atlas_cells (kind, entity_id, col, row, group_id, highlighted)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT (kind, entity_id) DO UPDATE SET
               col = excluded.col, row = excluded.row,
               group_id = excluded.group_id, highlighted = excluded.highlighted",
        )
        .bind(&c.kind)
        .bind(c.entity_id)
        .bind(c.col)
        .bind(c.row)
        .bind(c.group_id)
        .bind(c.highlighted)
        .execute(&mut *tx)
        .await
        .map_err(|e| match e {
            sqlx::Error::Database(ref d) if d.message().contains("UNIQUE") => {
                AppError::BadInput("that cell is already taken".into())
            }
            other => other.into(),
        })?;
    }
    tx.commit().await?;
    Ok(())
}

pub(crate) async fn remove_cell(pool: &SqlitePool, kind: &str, entity_id: i64) -> AppResult<()> {
    check_kind(kind)?;
    forget_entity(pool, kind, entity_id).await
}

pub(crate) async fn create_group(pool: &SqlitePool, name: &str, color: &str) -> AppResult<AtlasGroup> {
    let name = name.trim();
    if name.is_empty() || color.trim().is_empty() {
        return Err(AppError::BadInput("a group needs a name and a colour".into()));
    }
    let next: i64 = sqlx::query_scalar("SELECT COALESCE(MAX(position) + 1, 0) FROM atlas_groups")
        .fetch_one(pool)
        .await?;
    sqlx::query_as::<_, AtlasGroup>(
        "INSERT INTO atlas_groups (name, color, position) VALUES (?1, ?2, ?3)
         RETURNING id, name, color, position",
    )
    .bind(name)
    .bind(color.trim())
    .bind(next)
    .fetch_one(pool)
    .await
    .map_err(Into::into)
}

pub(crate) async fn update_group(pool: &SqlitePool, id: i64, name: &str, color: &str) -> AppResult<AtlasGroup> {
    let name = name.trim();
    if name.is_empty() || color.trim().is_empty() {
        return Err(AppError::BadInput("a group needs a name and a colour".into()));
    }
    sqlx::query_as::<_, AtlasGroup>(
        "UPDATE atlas_groups SET name = ?1, color = ?2 WHERE id = ?3
         RETURNING id, name, color, position",
    )
    .bind(name)
    .bind(color.trim())
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("atlas group {id}")))
}

/// Deleting a group leaves its hexagons in place, ungrouped (ON DELETE SET NULL).
pub(crate) async fn delete_group(pool: &SqlitePool, id: i64) -> AppResult<()> {
    let res = sqlx::query("DELETE FROM atlas_groups WHERE id = ?1")
        .bind(id)
        .execute(pool)
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("atlas group {id}")));
    }
    sqlx::query("UPDATE atlas_meta SET active_group_id = NULL WHERE id = 1 AND active_group_id = ?1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

fn check_text(kind: &str, text: &str) -> AppResult<()> {
    if !TEXT_KINDS.contains(&kind) {
        return Err(AppError::BadInput(format!("unknown atlas text kind {kind}")));
    }
    if text.trim().is_empty() {
        return Err(AppError::BadInput("text cannot be empty".into()));
    }
    Ok(())
}

pub(crate) async fn create_text(pool: &SqlitePool, kind: &str, x: f64, y: f64, text: &str) -> AppResult<AtlasText> {
    check_text(kind, text)?;
    sqlx::query_as::<_, AtlasText>(
        "INSERT INTO atlas_texts (kind, x, y, text) VALUES (?1, ?2, ?3, ?4)
         RETURNING id, kind, x, y, text, size",
    )
    .bind(kind)
    .bind(x)
    .bind(y)
    .bind(text.trim())
    .fetch_one(pool)
    .await
    .map_err(Into::into)
}

pub(crate) async fn update_text(
    pool: &SqlitePool,
    id: i64,
    kind: &str,
    x: f64,
    y: f64,
    text: &str,
    size: Option<f64>,
) -> AppResult<AtlasText> {
    check_text(kind, text)?;
    if let Some(s) = size {
        if !(4.0..=600.0).contains(&s) {
            return Err(AppError::BadInput("text size out of range".into()));
        }
    }
    sqlx::query_as::<_, AtlasText>(
        "UPDATE atlas_texts SET kind = ?1, x = ?2, y = ?3, text = ?4, size = ?5 WHERE id = ?6
         RETURNING id, kind, x, y, text, size",
    )
    .bind(kind)
    .bind(x)
    .bind(y)
    .bind(text.trim())
    .bind(size)
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("atlas text {id}")))
}

pub(crate) async fn delete_text(pool: &SqlitePool, id: i64) -> AppResult<()> {
    sqlx::query("DELETE FROM atlas_texts WHERE id = ?1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub(crate) async fn set_meta(pool: &SqlitePool, hl_color: &str, active_group_id: Option<i64>) -> AppResult<AtlasMeta> {
    sqlx::query_as::<_, AtlasMeta>(
        "UPDATE atlas_meta SET hl_color = ?1, active_group_id = ?2 WHERE id = 1
         RETURNING hl_color, active_group_id",
    )
    .bind(hl_color.trim())
    .bind(active_group_id)
    .fetch_one(pool)
    .await
    .map_err(Into::into)
}

// ---------- Tauri command surface ----------

#[tauri::command]
pub async fn get_atlas(state: State<'_, AppState>) -> AppResult<AtlasData> {
    get(&state.pool).await
}

#[tauri::command]
pub async fn save_atlas_cells(state: State<'_, AppState>, cells: Vec<AtlasCell>) -> AppResult<()> {
    save_cells(&state.pool, &cells).await
}

#[tauri::command]
pub async fn remove_atlas_cell(state: State<'_, AppState>, kind: String, entity_id: i64) -> AppResult<()> {
    remove_cell(&state.pool, &kind, entity_id).await
}

#[tauri::command]
pub async fn create_atlas_group(state: State<'_, AppState>, name: String, color: String) -> AppResult<AtlasGroup> {
    create_group(&state.pool, &name, &color).await
}

#[tauri::command]
pub async fn update_atlas_group(
    state: State<'_, AppState>,
    id: i64,
    name: String,
    color: String,
) -> AppResult<AtlasGroup> {
    update_group(&state.pool, id, &name, &color).await
}

#[tauri::command]
pub async fn delete_atlas_group(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    delete_group(&state.pool, id).await
}

#[tauri::command]
pub async fn create_atlas_text(
    state: State<'_, AppState>,
    kind: String,
    x: f64,
    y: f64,
    text: String,
) -> AppResult<AtlasText> {
    create_text(&state.pool, &kind, x, y, &text).await
}

#[tauri::command]
pub async fn update_atlas_text(
    state: State<'_, AppState>,
    id: i64,
    kind: String,
    x: f64,
    y: f64,
    text: String,
    size: Option<f64>,
) -> AppResult<AtlasText> {
    update_text(&state.pool, id, &kind, x, y, &text, size).await
}

#[tauri::command]
pub async fn delete_atlas_text(state: State<'_, AppState>, id: i64) -> AppResult<()> {
    delete_text(&state.pool, id).await
}

#[tauri::command]
pub async fn set_atlas_meta(
    state: State<'_, AppState>,
    hl_color: String,
    active_group_id: Option<i64>,
) -> AppResult<AtlasMeta> {
    set_meta(&state.pool, &hl_color, active_group_id).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_pool;

    fn cell(kind: &str, id: i64, col: i64, row: i64) -> AtlasCell {
        AtlasCell { kind: kind.into(), entity_id: id, col, row, group_id: Some(1), highlighted: false }
    }

    async fn note(pool: &SqlitePool, title: &str) -> i64 {
        sqlx::query_scalar(
            "INSERT INTO notes (title, body, date, created_at, updated_at)
             VALUES (?1, '', '2026-11-27', datetime('now'), datetime('now')) RETURNING id",
        )
        .bind(title)
        .fetch_one(pool)
        .await
        .unwrap()
    }

    #[tokio::test]
    async fn seeds_a_group_and_meta() {
        let pool = test_pool().await;
        let a = get(&pool).await.unwrap();
        assert!(a.cells.is_empty());
        assert_eq!(a.groups.len(), 1);
        assert_eq!(a.meta.hl_color, "accent");
        assert_eq!(a.meta.active_group_id, Some(a.groups[0].id));
    }

    #[tokio::test]
    async fn place_swap_and_cluster_move() {
        let pool = test_pool().await;
        let a = note(&pool, "A").await;
        let b = note(&pool, "B").await;
        save_cells(&pool, &[cell("note", a, 0, 0), cell("note", b, 1, 0)]).await.unwrap();

        // swap in one batch — the unique (col,row) index must not trip
        save_cells(&pool, &[cell("note", a, 1, 0), cell("note", b, 0, 0)]).await.unwrap();
        let cells = get(&pool).await.unwrap().cells;
        let pa = cells.iter().find(|c| c.entity_id == a).unwrap();
        assert_eq!((pa.col, pa.row), (1, 0));

        // move both one row down (a cluster move)
        save_cells(&pool, &[cell("note", a, 1, 1), cell("note", b, 0, 1)]).await.unwrap();
        assert!(get(&pool).await.unwrap().cells.iter().all(|c| c.row == 1));
    }

    #[tokio::test]
    async fn collision_outside_the_batch_is_rejected_atomically() {
        let pool = test_pool().await;
        let a = note(&pool, "A").await;
        let b = note(&pool, "B").await;
        let c = note(&pool, "C").await;
        save_cells(&pool, &[cell("note", a, 0, 0), cell("note", b, 1, 0)]).await.unwrap();
        let err = save_cells(&pool, &[cell("note", c, 5, 5), cell("note", a, 1, 0)]).await.unwrap_err();
        assert!(matches!(err, AppError::BadInput(_)));
        // nothing from the failed batch landed
        let cells = get(&pool).await.unwrap().cells;
        assert_eq!(cells.len(), 2);
        assert!(cells.iter().any(|x| x.entity_id == a && x.col == 0));
    }

    #[tokio::test]
    async fn orphans_are_pruned_and_groups_detach() {
        let pool = test_pool().await;
        let a = note(&pool, "A").await;
        save_cells(&pool, &[cell("note", a, 0, 0), cell("blueprint", 999, 1, 0)]).await.unwrap();
        let cells = get(&pool).await.unwrap().cells;
        assert_eq!(cells.len(), 1, "the blueprint that doesn't exist is dropped");

        let g = create_group(&pool, "Pipelines", "#e9b949").await.unwrap();
        save_cells(&pool, &[AtlasCell { group_id: Some(g.id), ..cell("note", a, 0, 0) }]).await.unwrap();
        delete_group(&pool, g.id).await.unwrap();
        assert_eq!(get(&pool).await.unwrap().cells[0].group_id, None);
    }

    #[tokio::test]
    async fn texts_roundtrip_and_validate() {
        let pool = test_pool().await;
        let t = create_text(&pool, "h1", 0.0, -14.0, "What I know").await.unwrap();
        assert_eq!(t.size, None);
        let t2 = update_text(&pool, t.id, "h2", 10.0, 20.0, "Pipelines", Some(44.0)).await.unwrap();
        assert_eq!(t2.kind, "h2");
        assert_eq!(t2.size, Some(44.0));
        assert!(update_text(&pool, t.id, "h2", 0.0, 0.0, "x", Some(1.0)).await.is_err());
        assert!(create_text(&pool, "banner", 0.0, 0.0, "x").await.is_err());
        assert!(create_text(&pool, "note", 0.0, 0.0, "   ").await.is_err());
        delete_text(&pool, t.id).await.unwrap();
        assert!(get(&pool).await.unwrap().texts.is_empty());
    }
}
