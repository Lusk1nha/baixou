//! A backup carries the data but not the secrets, and a restore replaces the data but keeps the secrets already saved.

use storage_sqlite::Database;

#[test]
fn a_backup_restores_the_data_and_leaves_the_secrets_alone() {
    let dir = std::env::temp_dir().join(format!("baixou-backup-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let seed = |db: &Database, name: &str| {
        db.read(|c| {
            c.execute(
                "INSERT INTO watch_items (id, kind, name, spec, status, created_at) VALUES (?1, 'product', ?2, '{}', 'active', 1)",
                rusqlite::params![name, name],
            )
            .map(drop)
        })
        .unwrap();
    };
    let names = |db: &Database| -> Vec<String> {
        db.read(|c| {
            let mut stmt = c.prepare("SELECT name FROM watch_items ORDER BY name")?;
            stmt.query_map([], |r| r.get(0))?.collect()
        })
        .unwrap()
    };
    let a = Database::open(&dir.join("a.sqlite")).unwrap();
    seed(&a, "ps5");
    seed(&a, "fone");
    a.save_telegram_bot("111:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "bot_a")
        .unwrap();
    let backup = dir.join("backup.sqlite");
    a.export_backup(&backup).unwrap();

    // The copy holds the items and none of the secrets.
    let copy = Database::open(&backup).unwrap();
    assert_eq!(names(&copy), ["fone", "ps5"]);
    assert_eq!(copy.telegram_token().unwrap(), None);
    drop(copy);

    // Another install, with its own item and its own Telegram bot.
    let b = Database::open(&dir.join("b.sqlite")).unwrap();
    seed(&b, "outra");
    b.save_telegram_bot("222:BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB", "bot_b")
        .unwrap();
    b.import_backup(&backup).unwrap();
    assert_eq!(names(&b), ["fone", "ps5"]);
    assert_eq!(
        b.telegram_token().unwrap().as_deref(),
        Some("222:BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB")
    );
    assert!(dir.join("b.before-import.sqlite").exists());

    // Not a backup: refused, nothing changed.
    let junk = dir.join("junk.sqlite");
    std::fs::write(&junk, "not a database").unwrap();
    assert!(b.import_backup(&junk).is_err());
    assert!(b.import_backup(&dir.join("missing.sqlite")).is_err());
    assert_eq!(names(&b), ["fone", "ps5"]);
    // Windows will not delete a file that is still open.
    drop((a, b));
    std::fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn a_reset_empties_everything_and_keeps_a_copy_without_the_secrets() {
    let dir = std::env::temp_dir().join(format!("baixou-reset-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let live = dir.join("live.sqlite");
    let db = Database::open(&live).unwrap();
    db.read(|c| {
        c.execute(
            "INSERT INTO watch_items (id, kind, name, spec, status, created_at) VALUES ('1', 'product', 'ps5', '{}', 'active', 1)",
            [],
        )
        .map(drop)
    })
    .unwrap();
    db.save_telegram_bot("111:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "bot_a")
        .unwrap();

    db.reset_all().unwrap();

    let count = |db: &Database, table: &str| -> i64 {
        db.read(|c| c.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0)))
            .unwrap()
    };
    assert_eq!(count(&db, "watch_items"), 0);
    assert_eq!(count(&db, "settings"), 0);
    assert_eq!(db.telegram_token().unwrap(), None);

    // The copy keeps the history (so "Restaurar" can bring it back) but never the secrets.
    let safety = Database::open(&dir.join("live.before-reset.sqlite")).unwrap();
    assert_eq!(count(&safety, "watch_items"), 1);
    assert_eq!(safety.telegram_token().unwrap(), None);
    // The live file no longer holds the old token in freed pages.
    let bytes = std::fs::read(&live).unwrap();
    assert!(!bytes.windows(10).any(|w| w == b"111:AAAAAA"));
    drop((db, safety));
    let _ = std::fs::remove_dir_all(&dir);
}
