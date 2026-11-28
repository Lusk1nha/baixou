//! Backup and restore of the whole database as one file (Settings → Sistema). The Telegram token and the AI key are
//! secrets, so a backup never carries them and a restore never touches the ones already saved.

use std::path::Path;

use rusqlite::Connection;
use watch::{Result, WatchError};

use crate::{
    Database,
    database::{MIGRATIONS, migrate, restrict_to_owner, storage},
};

/// Settings rows that are secrets: not exported, not replaced on import.
const SECRET: &str = "key LIKE 'telegram.%' OR key = 'judge.key'";

impl Database {
    /// Writes a consistent copy of the database to `dest` (a file that must not exist yet), without the secrets.
    ///
    /// # Errors
    /// `Storage` when the copy fails.
    pub fn export_backup(&self, dest: &Path) -> Result<()> {
        self.read(|c| {
            c.execute("VACUUM INTO ?1", [dest.to_string_lossy()])
                .map(drop)
        })?;
        let copy = Connection::open(dest).map_err(storage)?;
        copy.execute(&format!("DELETE FROM settings WHERE {SECRET}"), [])
            .map_err(storage)?;
        drop(copy);
        restrict_to_owner(dest)
    }

    /// Replaces everything in this database with the contents of a backup (an older one is migrated first; a newer
    /// one is refused). A safety copy of the current data is kept next to the database first.
    ///
    /// # Errors
    /// `InvalidInput` when the file is not a usable backup; `Storage`.
    pub fn import_backup(&self, src: &Path) -> Result<()> {
        let live = self
            .path
            .as_deref()
            .ok_or(WatchError::InvalidInput("backup"))?;
        if !src.is_file() {
            return Err(WatchError::InvalidInput("backup"));
        }
        // Work on a copy: the person's file stays as it was, and an older schema is brought up to date.
        let work = live.with_extension("import-work.sqlite");
        let _ = std::fs::remove_file(&work);
        std::fs::copy(src, &work).map_err(storage)?;
        let result = self.import_from_work(live, &work);
        for leftover in [
            work.clone(),
            work.with_extension("sqlite-wal"),
            work.with_extension("sqlite-shm"),
        ] {
            let _ = std::fs::remove_file(leftover);
        }
        result
    }

    /// Empties every table, the secrets included (Settings → Sistema → "Apagar tudo"), so the next start is a clean
    /// install. The data as it was is first copied next to the database as `before-reset.sqlite`, without the
    /// Telegram token and the AI key, so a mistaken reset can be undone with "Restaurar" (history is never lost
    /// silently, D9).
    ///
    /// # Errors
    /// `Storage`; the data is left as it was when the copy or the emptying fails.
    pub fn reset_all(&self) -> Result<()> {
        let live = self
            .path
            .as_deref()
            .ok_or(WatchError::InvalidInput("reset"))?;
        let safety = live.with_extension("before-reset.sqlite");
        let _ = std::fs::remove_file(&safety);
        self.read(|c| {
            c.execute("VACUUM INTO ?1", [safety.to_string_lossy()])
                .map(drop)
        })?;
        let copy = Connection::open(&safety).map_err(storage)?;
        copy.execute(&format!("DELETE FROM settings WHERE {SECRET}"), [])
            .map_err(storage)?;
        drop(copy);
        restrict_to_owner(&safety)?;

        let conn = self.lock();
        let tables: Vec<String> = {
            let mut stmt = conn
                .prepare(
                    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
                )
                .map_err(storage)?;
            stmt.query_map([], |r| r.get(0))
                .map_err(storage)?
                .collect::<rusqlite::Result<_>>()
                .map_err(storage)?
        };
        // Foreign keys off inside the transaction, so the order of the tables does not matter.
        conn.execute_batch("PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE")
            .map_err(storage)?;
        let emptied = tables
            .iter()
            .try_for_each(|table| conn.execute_batch(&format!("DELETE FROM \"{table}\"")));
        match emptied {
            Ok(()) => conn.execute_batch("COMMIT").map_err(storage)?,
            Err(e) => {
                let _ = conn.execute_batch("ROLLBACK; PRAGMA foreign_keys = ON");
                return Err(storage(e));
            }
        }
        // Freed pages would still hold the old text (the Telegram token among it): rewrite the file.
        conn.execute_batch("PRAGMA foreign_keys = ON; VACUUM; PRAGMA wal_checkpoint(TRUNCATE)")
            .map_err(storage)
    }

    fn import_from_work(&self, live: &Path, work: &Path) -> Result<()> {
        {
            let conn = Connection::open(work).map_err(|_| WatchError::InvalidInput("backup"))?;
            let version: i64 = conn
                .query_row("PRAGMA user_version", [], |r| r.get(0))
                .map_err(|_| WatchError::InvalidInput("backup"))?;
            let version = usize::try_from(version).unwrap_or(usize::MAX);
            let ok: String = conn
                .query_row("PRAGMA quick_check", [], |r| r.get(0))
                .map_err(|_| WatchError::InvalidInput("backup"))?;
            let has_items: bool = conn
                .query_row(
                    "SELECT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'watch_items')",
                    [],
                    |r| r.get(0),
                )
                .map_err(|_| WatchError::InvalidInput("backup"))?;
            if ok != "ok" || !has_items || version == 0 || version > MIGRATIONS.len() {
                return Err(WatchError::InvalidInput("backup"));
            }
            migrate(&conn, None)?;
        }
        // The data as it is now, in case the person changes their mind.
        let safety = live.with_extension("before-import.sqlite");
        let _ = std::fs::remove_file(&safety);
        self.read(|c| {
            c.execute("VACUUM INTO ?1", [safety.to_string_lossy()])
                .map(drop)
        })?;
        restrict_to_owner(&safety)?;

        let conn = self.lock();
        conn.execute("ATTACH DATABASE ?1 AS b", [work.to_string_lossy()])
            .map_err(storage)?;
        let copied = copy_all(&conn);
        let _ = conn.execute_batch("DETACH DATABASE b; PRAGMA foreign_keys = ON;");
        copied
    }
}

/// Every table of the backup replaces the same table here, in one transaction with foreign keys off (their order does
/// not matter then, and they are checked before it commits).
fn copy_all(conn: &Connection) -> Result<()> {
    conn.execute_batch("PRAGMA foreign_keys = OFF")
        .map_err(storage)?;
    let tables: Vec<String> = {
        let mut stmt = conn
            .prepare(
                "SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
                 AND name IN (SELECT name FROM b.sqlite_master WHERE type = 'table')",
            )
            .map_err(storage)?;
        stmt.query_map([], |r| r.get(0))
            .map_err(storage)?
            .collect::<rusqlite::Result<_>>()
            .map_err(storage)?
    };
    conn.execute_batch("BEGIN IMMEDIATE").map_err(storage)?;
    let run = || -> rusqlite::Result<()> {
        for table in &tables {
            if table == "settings" {
                conn.execute_batch(&format!(
                    "DELETE FROM main.settings WHERE NOT ({SECRET});
                     INSERT INTO main.settings SELECT * FROM b.settings WHERE NOT ({SECRET});"
                ))?;
            } else {
                conn.execute_batch(&format!(
                    "DELETE FROM main.\"{table}\"; INSERT INTO main.\"{table}\" SELECT * FROM b.\"{table}\";"
                ))?;
            }
        }
        let broken: i64 =
            conn.query_row("SELECT COUNT(*) FROM pragma_foreign_key_check", [], |r| {
                r.get(0)
            })?;
        if broken > 0 {
            return Err(rusqlite::Error::StatementChangedRows(0));
        }
        Ok(())
    };
    match run() {
        Ok(()) => conn.execute_batch("COMMIT").map_err(storage),
        Err(_) => {
            let _ = conn.execute_batch("ROLLBACK");
            Err(WatchError::InvalidInput("backup"))
        }
    }
}
