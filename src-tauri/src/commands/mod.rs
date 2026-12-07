pub mod atlas;
pub mod blueprints;
pub mod checkins;
pub mod export;
pub mod feedback;
pub mod hub;
pub mod images;
pub mod lists;
pub mod notes;
pub mod pins;
pub mod projects;
pub mod search;
pub mod voice_notes;
pub mod secrets;
pub mod tags;
pub mod todos;

use sqlx::SqlitePool;
use tokio::sync::Mutex;

pub struct AppState {
    pub pool: SqlitePool,
    // Passwords vault (Sprint 41): the Argon2id-derived key lives ONLY here in
    // backend memory while unlocked; None = locked. Zeroized on lock.
    pub vault_key: Mutex<Option<[u8; 32]>>,
}
