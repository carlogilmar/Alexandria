pub mod models;

use crate::error::{AppError, AppResult};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::SqlitePool;
use std::path::PathBuf;

#[cfg(test)]
use std::str::FromStr;

pub const BUNDLE_ID: &str = "com.alertmedia.bigpicture";
pub const DB_FILENAME: &str = "todos.db";

pub fn default_db_path() -> AppResult<PathBuf> {
    let base = dirs::data_dir().ok_or_else(|| {
        AppError::BadInput("could not resolve Application Support directory".into())
    })?;
    Ok(base.join(BUNDLE_ID).join(DB_FILENAME))
}

pub async fn open_pool(path: &PathBuf) -> AppResult<SqlitePool> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let existed = path.exists();
    let opts = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .foreign_keys(true);
    let pool = SqlitePoolOptions::new()
        .max_connections(8)
        .connect_with(opts)
        .await?;
    // Sprint 86: copy the DB aside before applying new migrations, so a bad
    // migration can never cost data again (0019 once wiped every Blueprint
    // connection). Best effort: a failed backup is logged, not fatal.
    if existed {
        if let Err(e) = backup_if_pending(&pool, path).await {
            eprintln!("[db] pre-migration backup failed: {e}");
        }
    }
    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}

/// How many pre-migration backups to keep next to the DB (newest first).
const BACKUPS_KEPT: usize = 3;

/// If the DB has migrations still to apply, writes a consistent copy next to
/// it (`todos.db.backup-YYYYMMDD-HHMMSS`, via `VACUUM INTO`, which is safe
/// with WAL) and prunes older backups. Returns the backup's path, or None when
/// nothing is pending (or the DB is brand new).
pub(crate) async fn backup_if_pending(
    pool: &SqlitePool,
    path: &std::path::Path,
) -> AppResult<Option<PathBuf>> {
    let has_table: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = '_sqlx_migrations'",
    )
    .fetch_one(pool)
    .await?;
    if has_table == 0 {
        return Ok(None);
    }
    let applied: Vec<i64> =
        sqlx::query_scalar("SELECT version FROM _sqlx_migrations WHERE success = 1")
            .fetch_all(pool)
            .await?;
    let migrator = sqlx::migrate!("./migrations");
    if migrator.iter().all(|m| applied.contains(&m.version)) {
        return Ok(None);
    }
    let stamp: String = sqlx::query_scalar("SELECT strftime('%Y%m%d-%H%M%S', 'now', 'localtime')")
        .fetch_one(pool)
        .await?;
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| DB_FILENAME.to_string());
    let prefix = format!("{name}.backup-");
    let dest = path.with_file_name(format!("{prefix}{stamp}"));
    if dest.exists() {
        return Ok(Some(dest));
    }
    sqlx::query("VACUUM INTO ?1")
        .bind(dest.to_string_lossy().into_owned())
        .execute(pool)
        .await?;

    // Keep the newest few; the timestamped names sort chronologically.
    if let Some(dir) = path.parent() {
        let mut backups: Vec<PathBuf> = std::fs::read_dir(dir)?
            .filter_map(|e| e.ok().map(|e| e.path()))
            .filter(|p| {
                p.file_name()
                    .map(|n| n.to_string_lossy().starts_with(&prefix))
                    .unwrap_or(false)
            })
            .collect();
        backups.sort();
        let extra = backups.len().saturating_sub(BACKUPS_KEPT);
        for old in backups.into_iter().take(extra) {
            let _ = std::fs::remove_file(old);
        }
    }
    Ok(Some(dest))
}

/// In-memory pool for tests. Single connection so all queries share the same DB.
#[cfg(test)]
pub async fn test_pool() -> SqlitePool {
    let opts = SqliteConnectOptions::from_str("sqlite::memory:")
        .unwrap()
        .foreign_keys(true);
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(opts)
        .await
        .expect("connect in-memory sqlite");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations");
    pool
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!(
            "alexandria-{tag}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[tokio::test]
    async fn backs_up_only_when_migrations_are_pending() {
        let dir = temp_dir("backup");
        let path = dir.join(DB_FILENAME);
        // Brand-new DB: fully migrated, nothing pending → no backup.
        let pool = open_pool(&path).await.unwrap();
        assert!(backup_if_pending(&pool, &path).await.unwrap().is_none());

        // Pretend the newest migration hasn't run yet.
        sqlx::query("DELETE FROM _sqlx_migrations WHERE version = (SELECT MAX(version) FROM _sqlx_migrations)")
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query("INSERT INTO blueprints (title, created_at, updated_at) VALUES ('kept', datetime('now'), datetime('now'))")
            .execute(&pool)
            .await
            .unwrap();
        let backup = backup_if_pending(&pool, &path).await.unwrap().expect("a backup");
        assert!(backup.exists());
        assert!(backup.file_name().unwrap().to_string_lossy().starts_with("todos.db.backup-"));
        pool.close().await;

        // The copy is a real, readable DB with the data in it.
        let opts = SqliteConnectOptions::new().filename(&backup);
        let copy = SqlitePoolOptions::new().connect_with(opts).await.unwrap();
        let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM blueprints WHERE title = 'kept'")
            .fetch_one(&copy)
            .await
            .unwrap();
        assert_eq!(n, 1);
        copy.close().await;
        let _ = std::fs::remove_dir_all(dir);
    }
}
