//! Use cases end to end over a real (in-memory) SQLite and a scripted source.

use std::sync::Arc;

use kernel::{FixedClock, HOUR_MS};
use storage_sqlite::Database;
use watch::{
    CheckOutcome, NewItem, Watch, WatchError,
    testing::{FakeSource, read},
};

const T0: i64 = 1_800_000_000_000;
const URL: &str = "https://www.kabum.com.br/produto/989702/ps5";

struct World {
    db: Arc<Database>,
    source: Arc<FakeSource>,
    clock: Arc<FixedClock>,
    watch: Watch,
}

fn world() -> World {
    let db = Arc::new(Database::in_memory().unwrap_or_else(|e| panic!("{e}")));
    let source = Arc::new(FakeSource::default());
    let clock = Arc::new(FixedClock::at(T0));
    let watch = Watch::new(db.clone(), source.clone(), clock.clone());
    World {
        db,
        source,
        clock,
        watch,
    }
}

fn new_item(target: Option<i64>) -> NewItem {
    NewItem {
        url: URL.into(),
        name: "PS5 Slim Digital".into(),
        target_minor: target,
        interval_minutes: 360,
    }
}

fn ok<T>(r: watch::Result<T>) -> T {
    r.unwrap_or_else(|e| panic!("{e}"))
}

#[tokio::test]
async fn adding_reuses_the_preview_and_starts_the_history() {
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    let preview = ok(w.watch.preview_link(URL).await);
    let id = ok(w
        .watch
        .add_item(new_item(Some(400_000)), Some(preview))
        .await);
    assert_eq!(w.source.calls().len(), 1, "one request for preview + add");

    let list = ok(w.db.watchlist(T0));
    assert_eq!(list.len(), 1);
    let row = &list[0];
    assert_eq!(
        (row.id.as_str(), row.price, row.target, row.health),
        (id.as_str(), Some(428_900), Some(400_000), "healthy")
    );
    assert_eq!(row.sparkline.last().copied().flatten(), Some(428_900));
    assert_eq!(
        row.store, "kabum.com.br",
        "the fake source names stores by host"
    );
    let detail = ok(w.db.item_detail(&id, T0)).unwrap_or_else(|| panic!("no detail"));
    assert_eq!(
        (
            detail.history.len(),
            detail.checks.len(),
            detail.rules.len()
        ),
        (1, 1, 2)
    );
}

#[tokio::test]
async fn nothing_is_saved_when_the_first_check_reads_no_price() {
    let w = world();
    w.source.script(URL, 1, [CheckOutcome::Gone]);
    let err = w.watch.add_item(new_item(None), None).await.err();
    assert!(matches!(err, Some(WatchError::NotReadable(_))));
    assert!(ok(w.db.watchlist(T0)).is_empty());
}

#[tokio::test]
async fn a_blocked_host_climbs_one_rung_and_remembers_it() {
    let w = world();
    let blocked = CheckOutcome::Blocked {
        signal: "amazon_bot_page".into(),
    };
    w.source.script(URL, 1, [blocked]);
    w.source.script(URL, 2, [read(449_900)]);
    let preview = ok(w.watch.preview_link(URL).await);
    assert_eq!((preview.rung, preview.outcome.kind().as_str()), (2, "read"));
    ok(w.watch.preview_link(URL).await);
    assert_eq!(
        w.source.calls().iter().map(|(_, r)| *r).collect::<Vec<_>>(),
        vec![1, 2, 2],
        "starts at rung 2 next time"
    );
}

#[tokio::test]
async fn a_drop_below_the_goal_writes_one_alert() {
    let w = world();
    w.source
        .script(URL, 1, [read(428_900), read(399_000), read(398_000)]);
    let id = ok(w.watch.add_item(new_item(Some(400_000)), None).await);
    for _ in 0..2 {
        w.clock.advance(6 * HOUR_MS);
        ok(w.watch.check_item(&id).await);
    }
    let alerts = ok(w.db.alerts_feed());
    let kinds: Vec<_> = alerts
        .iter()
        .map(|a| (a.kind.as_str(), a.price, a.previous_price))
        .collect();
    // 399_000 meets the goal and is a new low; 398_000 is lower still but both goals already fired. Newest first.
    assert_eq!(
        kinds,
        vec![
            ("new_low", Some(399_000), Some(428_900)),
            ("below_target", Some(399_000), Some(428_900))
        ]
    );
    assert!(!alerts[0].seen);
    ok(w.watch.mark_alerts_seen());
    assert!(ok(w.db.alerts_feed())[0].seen);
    let row = &ok(w.db.watchlist(w.clock_now()))[0];
    assert_eq!(
        (row.price, row.previous_price, row.lowest_price),
        (Some(398_000), Some(399_000), Some(398_000))
    );
}

#[tokio::test]
async fn three_blocks_open_the_breaker_and_the_store_goes_quiet() {
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    let id = ok(w.watch.add_item(new_item(None), None).await);
    let blocked = CheckOutcome::Blocked {
        signal: "http_403".into(),
    };
    w.source.script(
        URL,
        1,
        [
            blocked.clone(),
            blocked.clone(),
            blocked.clone(),
            blocked.clone(),
            blocked.clone(),
            blocked,
        ],
    );
    w.source.script(
        URL,
        2,
        [CheckOutcome::Blocked {
            signal: "http_403".into(),
        }],
    );
    for _ in 0..3 {
        w.clock.advance(HOUR_MS);
        ok(w.watch.check_item(&id).await);
    }
    let calls = w.source.calls().len();
    w.clock.advance(HOUR_MS);
    ok(w.watch.check_item(&id).await);
    assert_eq!(w.source.calls().len(), calls, "breaker open: no request");
    let store = &ok(w.db.stores(w.clock_now()))[0];
    assert_eq!(
        (store.state, store.rung, store.store.as_str()),
        ("blocked", 2, "kabum.com.br")
    );
    let row = &ok(w.db.watchlist(w.clock_now()))[0];
    assert_eq!((row.status, row.health), ("broken", "blocked"));
    assert_eq!(
        ok(w.db.alerts_feed())
            .iter()
            .map(|a| a.kind.as_str())
            .collect::<Vec<_>>(),
        vec!["item_broken"]
    );
}

#[tokio::test]
async fn archived_items_leave_the_list_but_keep_their_history() {
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    let id = ok(w.watch.add_item(new_item(None), None).await);
    ok(w.watch.archive_item(&id));
    assert!(ok(w.db.watchlist(T0)).is_empty());
    let detail = ok(w.db.item_detail(&id, T0)).unwrap_or_else(|| panic!("kept"));
    assert_eq!(
        (detail.summary.status, detail.history.len()),
        ("archived", 1)
    );
    assert!(matches!(
        w.watch.check_item(&id).await,
        Err(WatchError::InvalidTransition)
    ));
}

#[test]
fn the_file_is_owner_only_and_reopens_without_migrating_twice() {
    let dir = std::env::temp_dir().join(format!("baixou-test-{}", kernel::new_id()));
    let path = dir.join("baixou.sqlite");
    drop(Database::open(&path).unwrap_or_else(|e| panic!("{e}")));
    let db = Database::open(&path).unwrap_or_else(|e| panic!("{e}"));
    assert!(db.size_bytes() > 0);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mode = std::fs::metadata(&path)
            .map(|m| m.permissions().mode() & 0o777)
            .unwrap_or(0);
        assert_eq!(mode, 0o600);
    }
    drop(db);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn migrating_an_older_database_backs_it_up_first_owner_only() {
    let dir = std::env::temp_dir().join(format!("baixou-test-{}", kernel::new_id()));
    std::fs::create_dir_all(&dir).unwrap_or_else(|e| panic!("{e}"));
    let path = dir.join("baixou.sqlite");
    {
        let conn = rusqlite::Connection::open(&path).unwrap_or_else(|e| panic!("{e}"));
        conn.execute_batch(include_str!("../migrations/0001_init.sql"))
            .and_then(|()| conn.execute_batch("PRAGMA user_version = 1"))
            .unwrap_or_else(|e| panic!("{e}"));
    }
    drop(Database::open(&path).unwrap_or_else(|e| panic!("{e}")));
    let backup = dir.join("baixou.before-v2.sqlite");
    assert!(backup.exists(), "backup taken before migrating");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mode = std::fs::metadata(&backup)
            .map(|m| m.permissions().mode() & 0o777)
            .unwrap_or(0);
        assert_eq!(
            mode, 0o600,
            "the backup holds the same secrets as the database"
        );
    }
    let _ = std::fs::remove_dir_all(dir);
}

impl World {
    fn clock_now(&self) -> i64 {
        use kernel::Clock;
        self.clock.now_ms()
    }
}
