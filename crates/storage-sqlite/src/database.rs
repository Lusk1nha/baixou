//! Opening the file, owner-only permissions, forward-only migrations with a backup first.

use std::{
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard, PoisonError},
};

use rusqlite::Connection;
use watch::{Result, WatchError};

/// Embedded migrations, in order. Never edit an applied one: add the next.
pub(crate) const MIGRATIONS: [&str; 11] = [
    include_str!("../migrations/0001_init.sql"),
    include_str!("../migrations/0002_offer_store_name.sql"),
    include_str!("../migrations/0003_candidates.sql"),
    include_str!("../migrations/0004_candidate_opinion.sql"),
    include_str!("../migrations/0005_flights.sql"),
    include_str!("../migrations/0006_flight_alerts.sql"),
    include_str!("../migrations/0007_manual_offers.sql"),
    include_str!("../migrations/0008_item_images.sql"),
    include_str!("../migrations/0009_offer_shipping.sql"),
    include_str!("../migrations/0010_flight_options.sql"),
    include_str!("../migrations/0011_flight_target.sql"),
];

/// The one SQLite connection of the app.
pub struct Database {
    conn: Mutex<Connection>,
    pub(crate) path: Option<PathBuf>,
}

pub(crate) fn storage(e: impl std::fmt::Display) -> WatchError {
    WatchError::Storage(e.to_string())
}

impl Database {
    /// Opens (or creates) the database file and runs pending migrations.
    ///
    /// # Errors
    /// `Storage` when the file cannot be opened or a migration fails.
    pub fn open(path: &Path) -> Result<Self> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(storage)?;
        }
        create_owner_only(path)?;
        let conn = Connection::open(path).map_err(storage)?;
        migrate(&conn, Some(path))?;
        Ok(Self {
            conn: Mutex::new(conn),
            path: Some(path.to_owned()),
        })
    }

    /// A fresh in-memory database (tests).
    ///
    /// # Errors
    /// `Storage` when a migration fails.
    pub fn in_memory() -> Result<Self> {
        let conn = Connection::open_in_memory().map_err(storage)?;
        migrate(&conn, None)?;
        Ok(Self {
            conn: Mutex::new(conn),
            path: None,
        })
    }

    pub(crate) fn lock(&self) -> MutexGuard<'_, Connection> {
        self.conn.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Runs a read-only closure on the connection (read-side queries).
    ///
    /// # Errors
    /// `Storage` when a query fails.
    pub fn read<T>(&self, f: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> Result<T> {
        f(&self.lock()).map_err(storage)
    }

    /// Size of the database file in bytes.
    #[must_use]
    pub fn size_bytes(&self) -> u64 {
        self.path
            .as_deref()
            .and_then(|p| std::fs::metadata(p).ok())
            .map_or(0, |m| m.len())
    }
}

/// The backup holds the same secrets as the database (the Telegram token).
#[cfg(unix)]
pub(crate) fn restrict_to_owner(path: &Path) -> Result<()> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600)).map_err(storage)
}

#[cfg(not(unix))]
pub(crate) fn restrict_to_owner(_path: &Path) -> Result<()> {
    Ok(())
}

#[cfg(unix)]
fn create_owner_only(path: &Path) -> Result<()> {
    use std::os::unix::fs::OpenOptionsExt;
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .mode(0o600)
        .open(path)
        .map(drop)
        .map_err(storage)
}

// ponytail: Windows keeps the default ACL of the per-user app data folder; tighten it if the app is shared widely (D6).
#[cfg(not(unix))]
fn create_owner_only(_path: &Path) -> Result<()> {
    Ok(())
}

pub(crate) fn migrate(conn: &Connection, path: Option<&Path>) -> Result<()> {
    conn.execute_batch(
        "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;",
    )
    .map_err(storage)?;
    let applied: i64 = conn
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .map_err(storage)?;
    let applied = usize::try_from(applied).unwrap_or(0);
    if applied > 0
        && applied < MIGRATIONS.len()
        && let Some(path) = path
    {
        let backup = path.with_extension(format!("before-v{}.sqlite", applied + 1));
        conn.execute("VACUUM INTO ?1", [backup.to_string_lossy()])
            .map_err(storage)?;
        restrict_to_owner(&backup)?;
    }
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(applied) {
        conn.execute_batch(&format!(
            "BEGIN; {sql}\nPRAGMA user_version = {}; COMMIT;",
            i + 1
        ))
        .map_err(storage)?;
    }
    Ok(())
}
