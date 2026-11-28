//! Use cases end to end over a real (in-memory) SQLite and a scripted source.

use std::sync::Arc;

use kernel::{FixedClock, HOUR_MS};
use storage_sqlite::Database;
use watch::{
    CheckOutcome, NewItem, Ports, Watch, WatchError, WatchEvent,
    testing::{FakeFlights, FakeJudge, FakeNotifier, FakeProbe, FakeSource, RecordingEvents, read},
};

const T0: i64 = 1_800_000_000_000;
const URL: &str = "https://www.kabum.com.br/produto/989702/ps5";

struct World {
    db: Arc<Database>,
    source: Arc<FakeSource>,
    clock: Arc<FixedClock>,
    probe: Arc<FakeProbe>,
    events: Arc<RecordingEvents>,
    judge: Arc<FakeJudge>,
    flights: Arc<FakeFlights>,
    watch: Watch,
}

fn world() -> World {
    let db = Arc::new(Database::in_memory().unwrap_or_else(|e| panic!("{e}")));
    let source = Arc::new(FakeSource::default());
    let clock = Arc::new(FixedClock::at(T0));
    let probe = Arc::new(FakeProbe::default());
    let events = Arc::new(RecordingEvents::default());
    let judge = Arc::new(FakeJudge::default());
    let flights = Arc::new(FakeFlights::default());
    let watch = Watch::new(Ports {
        storage: db.clone(),
        source: source.clone(),
        clock: clock.clone(),
        probe: probe.clone(),
        events: events.clone(),
        judge: judge.clone(),
        flights: flights.clone(),
    });
    World {
        db,
        source,
        clock,
        probe,
        events,
        judge,
        flights,
        watch,
    }
}

const NEVER_STOP: &(dyn Fn() -> bool + Sync) = &|| false;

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
    w.source.script(
        URL,
        1,
        [read(428_900), read(399_000), read(398_000), read(390_000)],
    );
    let id = ok(w.watch.add_item(new_item(Some(400_000)), None).await);
    for _ in 0..3 {
        w.clock.advance(6 * HOUR_MS);
        ok(w.watch.check_item(&id).await);
    }
    let alerts = ok(w.db.alerts_feed());
    let kinds: Vec<_> = alerts
        .iter()
        .map(|a| (a.kind.as_str(), a.price, a.previous_price))
        .collect();
    // 399_000 meets the goal and is a new low; 398_000 is lower still but under 1% below the last new low (noise);
    // 390_000 is a new low again. The goal does not repeat. Newest first.
    assert_eq!(
        kinds,
        vec![
            ("new_low", Some(390_000), Some(398_000)),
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
        (Some(390_000), Some(398_000), Some(390_000))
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

#[tokio::test]
async fn the_scheduler_checks_only_what_is_due_and_catches_up_after_a_long_sleep() {
    let w = world();
    w.source.script(URL, 1, [read(428_900), read(399_000)]);
    let id = ok(w.watch.add_item(new_item(Some(400_000)), None).await);
    assert_eq!(
        ok(w.watch.run_due_checks(NEVER_STOP).await).checked,
        0,
        "just checked when added"
    );
    // The laptop sleeps for three days: on wake, the overdue offer is checked once, not once per missed interval.
    w.clock.advance(72 * HOUR_MS);
    let report = ok(w.watch.run_due_checks(NEVER_STOP).await);
    assert_eq!((report.checked, report.offline), (1, false));
    assert_eq!(ok(w.watch.run_due_checks(NEVER_STOP).await).checked, 0);
    let events = w.events.events();
    assert!(events.contains(&WatchEvent::ItemChecked {
        item_id: id.clone()
    }));
    assert!(
        events.contains(&WatchEvent::AlertsRaised {
            item_id: id,
            count: 2
        }),
        "goal + new low"
    );
}

#[tokio::test]
async fn offline_runs_record_nothing_and_a_store_down_while_online_counts() {
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    let id = ok(w.watch.add_item(new_item(None), None).await);
    w.source.script(URL, 1, [CheckOutcome::Network]);
    w.source.script(URL, 2, [CheckOutcome::Network]);
    w.probe.set_online(false);
    w.clock.advance(7 * HOUR_MS);
    assert!(ok(w.watch.run_due_checks(NEVER_STOP).await).offline);
    assert_eq!(
        ok(w.db.item_detail(&id, T0)).map(|d| d.checks.len()),
        Some(1),
        "nothing recorded offline"
    );
    assert!(matches!(
        w.watch.check_item(&id).await,
        Err(WatchError::Offline)
    ));
    w.probe.set_online(true);
    ok(w.watch.check_item(&id).await);
    let detail = ok(w.db.item_detail(&id, w.clock_now())).unwrap_or_else(|| panic!("item"));
    assert_eq!(
        detail.checks.last().map(|c| c.outcome),
        Some("network"),
        "store down while online is recorded"
    );
}

#[tokio::test]
async fn alerts_are_delivered_once_per_channel_retried_on_failure_and_held_in_quiet_hours() {
    let w = world();
    w.source.script(URL, 1, [read(428_900), read(399_000)]);
    let id = ok(w.watch.add_item(new_item(Some(400_000)), None).await);
    w.clock.advance(7 * HOUR_MS);
    ok(w.watch.check_item(&id).await);
    let desktop = FakeNotifier::default();

    assert_eq!(
        ok(w.watch.deliver_alerts(&[&desktop], true).await),
        0,
        "quiet hours hold them"
    );
    desktop.set_failing(true);
    assert_eq!(ok(w.watch.deliver_alerts(&[&desktop], false).await), 0);
    desktop.set_failing(false);
    assert_eq!(
        ok(w.watch.deliver_alerts(&[&desktop], false).await),
        1,
        "retried next round; the goal and the new low of one check go out as one"
    );
    assert_eq!(
        ok(w.watch.deliver_alerts(&[&desktop], false).await),
        0,
        "never twice"
    );
    let sent = desktop.sent();
    assert_eq!(
        (sent[0].item_name.as_str(), sent[0].kind),
        ("PS5 Slim Digital", watch::AlertKind::BelowTarget)
    );
    assert_eq!(
        (sent[0].price_minor, sent[0].previous_minor),
        (Some(399_000), Some(428_900))
    );
    assert_eq!(ok(w.db.diagnostics()).pending_alerts, 0);
}

#[tokio::test]
async fn day_old_alerts_stay_in_the_feed_but_are_not_pushed() {
    let w = world();
    w.source.script(URL, 1, [read(428_900), read(399_000)]);
    let id = ok(w.watch.add_item(new_item(Some(400_000)), None).await);
    w.clock.advance(7 * HOUR_MS);
    ok(w.watch.check_item(&id).await);
    w.clock.advance(25 * HOUR_MS);
    let desktop = FakeNotifier::default();
    assert_eq!(ok(w.watch.deliver_alerts(&[&desktop], false).await), 0);
    assert_eq!(ok(w.db.alerts_feed()).len(), 2);
}

#[tokio::test]
async fn a_new_interval_applies_to_every_offer() {
    let w = world();
    w.source.script(URL, 1, [read(428_900), read(428_900)]);
    let id = ok(w.watch.add_item(new_item(None), None).await);
    ok(w.watch.change_check_interval(24));
    w.clock.advance(7 * HOUR_MS);
    ok(w.watch.check_item(&id).await);
    w.clock.advance(7 * HOUR_MS);
    assert_eq!(
        ok(w.watch.run_due_checks(NEVER_STOP).await).checked,
        0,
        "next check is 24 h after the last"
    );
    assert!(w.watch.change_check_interval(0).is_err());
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

#[test]
fn telegram_setup_goes_token_then_chat_and_a_new_token_starts_over() {
    let w = world();
    let setup = |db: &Database| ok(db.telegram());
    assert_eq!(setup(&w.db), storage_sqlite::TelegramSetup::default());
    ok(w.db.save_telegram_bot("1:tok", "baixou_bot"));
    assert_eq!(ok(w.db.telegram_target()), None, "no chat yet: no channel");
    ok(w.db.save_telegram_chat("42", "Ana"));
    assert_eq!(
        (setup(&w.db).bot.as_deref(), setup(&w.db).chat.as_deref()),
        (Some("baixou_bot"), Some("Ana"))
    );
    assert_eq!(
        ok(w.db.telegram_target()),
        Some(("1:tok".into(), "42".into()))
    );
    ok(w.db.save_telegram_bot("2:tok", "other_bot"));
    assert_eq!(setup(&w.db).chat, None, "a new bot needs its own chat");
    ok(w.db.clear_telegram());
    assert_eq!(ok(w.db.telegram_token()), None);
}

#[test]
fn the_ai_judge_turns_off_forgetting_the_key_but_not_the_endpoint() {
    let w = world();
    assert_eq!(ok(w.db.judge_target()), None, "off by default");
    ok(w.db.save_judge("https://api.example.com/v1", "small", Some("sk-1")));
    assert_eq!(
        ok(w.db.judge_target()).map(|t| (t.model, t.key)),
        Some(("small".into(), Some("sk-1".into())))
    );
    ok(w.db.disable_judge());
    assert_eq!(ok(w.db.judge_target()), None);
    let setup = ok(w.db.judge());
    assert_eq!(
        (setup.enabled, setup.endpoint.as_deref(), setup.has_key),
        (false, Some("https://api.example.com/v1"), false)
    );
}

#[tokio::test]
async fn a_typed_price_is_a_manual_read_even_far_from_the_last_one() {
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    let id = ok(w.watch.add_item(new_item(None), None).await);
    let detail = ok(w.db.item_detail(&id, w.clock_now())).unwrap_or_else(|| panic!("no detail"));
    let offer = detail.offers[0].id.clone();

    w.clock.advance(HOUR_MS);
    assert!(matches!(
        w.watch.set_manual_price(&id, &offer, 0),
        Err(WatchError::InvalidInput(_))
    ));
    ok(w.watch.set_manual_price(&id, &offer, 199_900));

    let detail = ok(w.db.item_detail(&id, w.clock_now())).unwrap_or_else(|| panic!("no detail"));
    assert_eq!(
        detail.offers[0].price,
        Some(199_900),
        "a 53% drop is taken at once"
    );
}

#[tokio::test]
async fn a_store_that_shows_the_barcode_teaches_the_item_once() {
    use kernel::Money;
    use watch::Listing;
    const TERABYTE: &str = "https://www.terabyteshop.com.br/produto/1/ssd";
    const PICHAU: &str = "https://www.pichau.com.br/ssd";
    let with_gtin = |minor| CheckOutcome::Read {
        price: Money::new(minor, "BRL"),
        list_price: None,
        listing: Listing {
            title: Some("SSD".into()),
            gtin: Some("00740617344790".into()),
            mpn: Some("SNV3S/1000G".into()),
            ..Listing::default()
        },
    };
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    w.source.script(TERABYTE, 1, [with_gtin(119_990)]);
    w.source.script(PICHAU, 1, [with_gtin(121_990)]);
    let id = ok(w.watch.add_item(new_item(None), None).await);

    assert!(ok(w.watch.add_offer(&id, TERABYTE, None).await).learned);
    assert!(
        !ok(w.watch.add_offer(&id, PICHAU, None).await).learned,
        "it already knows them: no new search"
    );
}

#[tokio::test]
async fn a_store_that_cannot_be_read_is_kept_by_its_typed_price_and_never_scheduled() {
    const MAGALU: &str = "https://www.magazineluiza.com.br/p/123";
    let w = world();
    w.source.script(URL, 1, [read(428_900), read(428_900)]);
    let id = ok(w.watch.add_item(new_item(None), None).await);
    let calls = w.source.calls().len();

    w.clock.advance(HOUR_MS);
    ok(w.watch.add_manual_offer(&id, MAGALU, 399_900));
    assert!(matches!(
        w.watch.add_manual_offer(&id, MAGALU, 399_900),
        Err(WatchError::DuplicateOffer)
    ));
    assert_eq!(
        w.source.calls().len(),
        calls,
        "no request for a typed store"
    );

    let detail = ok(w.db.item_detail(&id, w.clock_now())).unwrap_or_else(|| panic!("no detail"));
    let magalu = &detail.offers[1];
    assert_eq!(
        (magalu.price, magalu.manual, magalu.best),
        (Some(399_900), true, true)
    );

    // Two days on, the readable store is due and checked; the typed one never is.
    w.clock.advance(2 * 24 * HOUR_MS);
    ok(w.watch.run_due_checks(&|| false).await);
    ok(w.watch.check_item(&id).await);
    assert!(
        w.source
            .calls()
            .iter()
            .all(|c| !c.0.contains("magazineluiza")),
        "the scheduler and check-now skip it"
    );
}

#[tokio::test]
async fn a_cheaper_store_becomes_the_best_price_and_dropping_it_keeps_its_history() {
    const AMAZON: &str = "https://www.amazon.com.br/dp/B0CL5KNB9M";
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    w.source.script(AMAZON, 1, [read(399_900)]);
    let id = ok(w.watch.add_item(new_item(None), None).await);

    w.clock.advance(HOUR_MS);
    let offer = ok(w.watch.add_offer(&id, AMAZON, None).await).offer_id;
    assert!(matches!(
        w.watch.add_offer(&id, AMAZON, None).await,
        Err(WatchError::DuplicateOffer)
    ));
    assert_eq!(
        w.source.calls().len(),
        2,
        "a duplicate is refused before any request"
    );

    let row = &ok(w.db.watchlist(w.clock_now()))[0];
    assert_eq!(
        (row.store.as_str(), row.price, row.offer_count),
        ("amazon.com.br", Some(399_900), 2)
    );
    let detail = ok(w.db.item_detail(&id, w.clock_now())).unwrap_or_else(|| panic!("no detail"));
    let best: Vec<_> = detail
        .offers
        .iter()
        .map(|o| (o.store.as_str(), o.best))
        .collect();
    assert_eq!(best, vec![("kabum.com.br", false), ("amazon.com.br", true)]);
    let series: Vec<_> = detail.history.iter().map(|p| p.price).collect();
    assert_eq!(
        series,
        vec![Some(428_900), Some(399_900)],
        "best price over time"
    );
    let kinds: Vec<_> = ok(w.db.alerts_feed())
        .iter()
        .map(|a| a.kind.clone())
        .collect();
    assert_eq!(
        kinds,
        vec!["new_low".to_owned()],
        "a cheaper store is a new low"
    );

    // A dropped store no longer counts (it may have been the wrong product), but its reads stay stored.
    ok(w.watch.drop_offer(&id, &offer));
    let row = &ok(w.db.watchlist(w.clock_now()))[0];
    assert_eq!(
        (row.price, row.lowest_price, row.offer_count),
        (Some(428_900), Some(428_900), 1)
    );
    let kabum = &ok(w.db.item_detail(&id, w.clock_now()))
        .unwrap_or_else(|| panic!("no detail"))
        .offers[0];
    assert!(matches!(
        w.watch.drop_offer(&id, &kabum.id),
        Err(WatchError::LastOffer)
    ));
    assert_eq!(
        ok(w.db.item_detail(&id, w.clock_now())).map(|d| d.history.len()),
        Some(1)
    );
}

#[tokio::test]
async fn discovery_finds_judges_and_remembers_the_users_verdicts() {
    use kernel::DAY_MS;
    use watch::{Candidate, SearchOutcome};
    const AMAZON: &str = "https://www.amazon.com.br/dp/B0FPGF9J2J";
    const CASE: &str = "https://www.amazon.com.br/dp/B0CAPA0001";
    let candidate = |url: &str, title: &str, price| Candidate {
        url: url.into(),
        host: "amazon.com.br".into(),
        store: "Amazon".into(),
        title: title.into(),
        price_minor: Some(price),
        seller: None,
    };
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    w.source.script(AMAZON, 1, [read(419_900)]);
    w.source.script_search(
        "amazon.com.br",
        "title",
        SearchOutcome::Found(vec![
            candidate(CASE, "Capa para PS5 Slim Digital", 9_900),
            candidate(AMAZON, "Console PS5 Slim Digital 825GB", 419_900),
        ]),
    );
    w.source
        .script_search("kabum.com.br", "title", SearchOutcome::Found(vec![]));
    w.source.script_search(
        "loja.com.br",
        "title",
        SearchOutcome::Blocked {
            signal: "http_403".into(),
        },
    );
    let id = ok(w.watch.add_item(new_item(None), None).await);

    let report = ok(w.watch.find_offers(&id).await);
    assert_eq!(
        (report.stores, report.found, report.same),
        (2, 2, 0),
        "the item's own store is not searched"
    );
    let detail =
        |w: &World| ok(w.db.item_detail(&id, w.clock_now())).unwrap_or_else(|| panic!("no detail"));
    let found: Vec<_> = detail(&w)
        .candidates
        .iter()
        .map(|c| (c.url.clone(), c.verdict.clone(), c.reasons.clone()))
        .collect();
    assert_eq!(
        found,
        vec![
            (
                AMAZON.to_owned(),
                "probable".to_owned(),
                vec!["title_similar".to_owned()]
            ),
            (
                CASE.to_owned(),
                "different".to_owned(),
                vec!["accessory".to_owned()]
            ),
        ]
    );
    assert!(detail(&w).searched_at.is_some());

    let [probable, case] = [0, 1].map(|i| detail(&w).candidates[i].id.clone());
    ok(w.watch.accept_candidate(&id, &probable).await);
    let origins: Vec<String> =
        w.db.read(|c| {
            c.prepare("SELECT origin FROM offers WHERE item_id = ?1 ORDER BY created_at")?
                .query_map([&id], |r| r.get(0))?
                .collect()
        })
        .unwrap_or_else(|e| panic!("{e}"));
    assert_eq!(
        origins,
        ["pasted", "found"],
        "an accepted candidate is marked as found"
    );
    ok(w.watch.reject_candidate(&id, &case));
    let after = detail(&w);
    assert_eq!((after.offers.len(), after.candidates.len()), (2, 0));
    assert_eq!(
        after.summary.price,
        Some(419_900),
        "the accepted store is now the best price"
    );

    ok(w.watch.find_offers(&id).await);
    assert!(
        detail(&w).candidates.is_empty(),
        "a rejected link is never suggested again"
    );

    assert_eq!(ok(w.watch.search_due().await), None, "searched today");
    w.clock.advance(8 * DAY_MS);
    assert!(ok(w.watch.search_due().await).is_some(), "a week later");
}

#[tokio::test]
async fn the_ai_judge_sees_only_probable_candidates_and_each_link_once() {
    use watch::{Candidate, Opinion, OpinionVerdict, SearchOutcome};
    let candidate = |url: &str, title: &str| Candidate {
        url: url.into(),
        host: "amazon.com.br".into(),
        store: "Amazon".into(),
        title: title.into(),
        price_minor: Some(419_900),
        seller: None,
    };
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    w.source.script_search(
        "amazon.com.br",
        "title",
        SearchOutcome::Found(vec![
            candidate(
                "https://www.amazon.com.br/dp/B1",
                "Console PS5 Slim Digital 825GB",
            ),
            candidate(
                "https://www.amazon.com.br/dp/B2",
                "Capa para PS5 Slim Digital",
            ),
        ]),
    );
    w.judge.answer(Some(Opinion {
        verdict: OpinionVerdict::Same,
        reason: "Mesmo console, mesma edição.".into(),
    }));
    let id = ok(w.watch.add_item(new_item(None), None).await);

    ok(w.watch.find_offers(&id).await);
    ok(w.watch.find_offers(&id).await);

    assert_eq!(
        w.judge.asked(),
        vec!["Console PS5 Slim Digital 825GB".to_owned()],
        "a vetoed one is never asked, and a judged link is not asked again"
    );
    let detail = ok(w.db.item_detail(&id, T0)).unwrap_or_else(|| panic!("no detail"));
    let opinion = detail.candidates[0]
        .opinion
        .as_ref()
        .map(|o| (o.verdict.as_str(), o.reason.as_str()));
    assert_eq!(opinion, Some(("same", "Mesmo console, mesma edição.")));
    assert!(detail.candidates[1].opinion.is_none());
}

#[tokio::test]
async fn a_flight_window_is_searched_date_by_date_and_the_early_pick_shown() {
    use watch::{FLIGHT_EVERY_MS as FLIGHT_EVERY, Fare, FlightOutcome, FlightVerdict, NewFlight};
    let fare = |price, departs: &str| Fare {
        price_minor: price,
        airline: "LATAM".into(),
        stops: 1,
        departs: departs.into(),
        arrives: "06:39".into(),
    };
    let w = world();
    // 2027-02-04: the 08:40 fare is cheaper but leaves before 19h; 2027-02-05: nothing found
    w.flights.script(
        "2027-02-04",
        FlightOutcome::Fares {
            fares: vec![
                fare(320_600, "08:40"),
                fare(321_200, "19:30"),
                fare(371_700, "22:45"),
            ],
            verdict: Some(FlightVerdict::Low(Some(11_600))),
        },
    );
    w.flights.script("2027-02-05", FlightOutcome::NotFound);
    let id = ok(w.watch.add_flight(NewFlight {
        origin: "GRU".into(),
        destination: "Calama".into(),
        window_start: "2027-02-04".into(),
        window_end: "2027-02-05".into(),
        trip_days: Some(6),
        target_date: Some("2027-02-04".into()),
        depart_after: Some("19:00".into()),
        passengers: 1,
    }));
    assert!(
        ok(w.db.flights(T0))[0].last_checked_at.is_none(),
        "saved before any search"
    );

    ok(w.watch.check_flight(&id).await);
    let searched = w.flights.searched();
    assert_eq!(searched.len(), 2);
    assert_eq!(searched[1].return_date.as_deref(), Some("2027-02-11"));
    let view = ok(w.db.flights(T0)).remove(0);
    assert_eq!(view.health, "healthy");
    assert_eq!(
        view.days[0].fare.as_ref().map(|f| f.price),
        Some(321_200),
        "the time filter applies"
    );
    assert!(view.days[1].fare.is_none());
    assert_eq!(
        (view.verdict.as_deref(), view.verdict_amount),
        (Some("low"), Some(11_600))
    );
    assert_eq!(view.history.len(), 1);
    // Every flight listed is kept, the filtered-out ones too, cheapest first.
    let kept: Vec<_> = view.days[0]
        .options
        .iter()
        .map(|f| (f.price, f.departs.as_str()))
        .collect();
    assert_eq!(
        kept,
        [(320_600, "08:40"), (321_200, "19:30"), (371_700, "22:45")]
    );
    // The first check already says "low": Google's verdict is an alert of its own, with how far below normal.
    let first = ok(w.db.alerts_feed());
    assert_eq!(first.len(), 1);
    assert_eq!(
        (
            first[0].kind.as_str(),
            first[0].price,
            first[0].previous_price
        ),
        ("verdict_low", Some(321_200), Some(11_600))
    );

    assert!(
        !ok(w.watch.check_due_flight().await),
        "next check is 12 h away"
    );
    w.clock.advance(13 * HOUR_MS);
    w.flights.script("2027-02-04", FlightOutcome::Network);
    w.flights.script("2027-02-05", FlightOutcome::Network);
    assert!(ok(w.watch.check_due_flight().await));
    assert_eq!(
        ok(w.db.flights(T0))[0].history.len(),
        1,
        "offline: nothing recorded"
    );
    assert!(
        !ok(w.watch.check_due_flight().await),
        "retried in an hour, not every minute"
    );

    // A real new low on the next check: one alert, in the same outbox as the items', delivered once.
    w.clock.advance(FLIGHT_EVERY);
    w.flights.script(
        "2027-02-04",
        FlightOutcome::Fares {
            fares: vec![fare(312_000, "19:30")],
            verdict: None,
        },
    );
    ok(w.watch.check_flight(&id).await);
    let feed = ok(w.db.alerts_feed());
    assert_eq!(
        feed.len(),
        2,
        "the verdict alert of the first check, and this new low"
    );
    assert_eq!(feed[0].kind, "new_low");
    assert_eq!(
        (
            feed[0].subject,
            feed[0].item_name.as_str(),
            feed[0].price,
            feed[0].previous_price
        ),
        ("flight", "GRU → Calama", Some(312_000), Some(321_200))
    );
    let desktop = FakeNotifier::default();
    // Both are pending for the same flight: one notification, the most important one (the new low).
    assert_eq!(ok(w.watch.deliver_alerts(&[&desktop], false).await), 1);
    assert_eq!(
        ok(w.watch.deliver_alerts(&[&desktop], false).await),
        0,
        "never twice"
    );
    w.clock.advance(FLIGHT_EVERY);
    ok(w.watch.check_flight(&id).await);
    assert_eq!(
        ok(w.db.alerts_feed()).len(),
        2,
        "the same price again is not news"
    );
    let detail = ok(w.db.flight_detail(&id, T0)).unwrap_or_else(|| panic!("no detail"));
    assert_eq!(detail.checks.len(), 3, "the offline run left no check");
    assert_eq!(detail.checks[0].days.len(), 2);
    assert_eq!(detail.checks[0].verdict.as_deref(), Some("low"));
    assert_eq!((detail.alerts.len(), detail.alerts[0].price), (2, 312_000));
    assert_eq!(detail.alerts[1].kind, "verdict_low");

    ok(w.watch.archive_flight(&id));
    assert!(
        ok(w.db.flights(T0)).is_empty(),
        "archived: out of the list, history kept"
    );
}

#[tokio::test]
async fn an_unsupported_store_is_answered_at_once_without_climbing() {
    const ML: &str = "https://produto.mercadolivre.com.br/MLB-1-console-_JM";
    let w = world();
    w.source.script(
        ML,
        1,
        [CheckOutcome::Blocked {
            signal: watch::UNSUPPORTED_STORE.into(),
        }],
    );
    let preview = ok(w.watch.preview_link(ML).await);
    assert!(matches!(preview.outcome, CheckOutcome::Blocked { .. }));
    assert_eq!(
        w.source.calls(),
        vec![(ML.to_owned(), 1)],
        "rung 2 is never tried (it would only wait the store's gap)"
    );
}

#[tokio::test]
async fn an_aggregators_link_into_a_store_the_item_already_has_is_not_another_offer() {
    use watch::{Candidate, SearchOutcome};
    let link = |url: &str, host: &str| Candidate {
        url: url.into(),
        host: host.into(),
        store: String::new(),
        title: "Console PS5 Slim Digital 825GB".into(),
        price_minor: None,
        seller: None,
    };
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    w.source.script_search(
        "pelando.com.br",
        "title",
        SearchOutcome::Found(vec![
            link(
                "https://www.kabum.com.br/produto/111/outro-anuncio",
                "kabum.com.br",
            ),
            link("https://www.amazon.com.br/dp/B0FPGF9J2J", "amazon.com.br"),
        ]),
    );
    let id = ok(w.watch.add_item(new_item(None), None).await);

    let report = ok(w.watch.find_offers(&id).await);
    let found: Vec<String> = ok(w.db.item_detail(&id, w.clock_now()))
        .unwrap_or_else(|| panic!("no detail"))
        .candidates
        .into_iter()
        .map(|c| c.url)
        .collect();
    assert_eq!(report.found, 1);
    assert_eq!(found, ["https://www.amazon.com.br/dp/B0FPGF9J2J"]);
}

/// A source that reads storage itself, as the shell's Pelando switch reads Settings on every call. The use cases must
/// not ask it while a unit of work holds the connection: the lock is not reentrant and the v0.2.0 draft froze right
/// after adding an item (the search after it never started, and every screen waited on the database).
struct ReadsSettings {
    inner: Arc<FakeSource>,
    db: Arc<Database>,
}

impl ReadsSettings {
    fn touch(&self) {
        drop(self.db.settings());
    }
}

impl watch::PriceSource for ReadsSettings {
    fn max_rung(&self) -> u8 {
        self.inner.max_rung()
    }
    fn store_name(&self, link: &watch::ProductLink) -> String {
        self.inner.store_name(link)
    }
    fn fetch<'a>(&'a self, url: &'a str, rung: u8) -> kernel::BoxFuture<'a, CheckOutcome> {
        self.inner.fetch(url, rung)
    }
    fn search_hosts(&self) -> Vec<String> {
        self.touch();
        self.inner.search_hosts()
    }
    fn can_search(&self, host: &str) -> bool {
        self.touch();
        self.inner.can_search(host)
    }
    fn manual_searches(&self, text: &str) -> Vec<watch::ManualSearch> {
        self.touch();
        self.inner.manual_searches(text)
    }
    fn search<'a>(
        &'a self,
        host: &'a str,
        query: &'a watch::SearchQuery,
        rung: u8,
    ) -> kernel::BoxFuture<'a, watch::SearchOutcome> {
        self.inner.search(host, query, rung)
    }
}

#[test]
fn searching_never_asks_the_source_while_the_database_is_held() {
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    let watch = Arc::new(Watch::new(Ports {
        storage: w.db.clone(),
        source: Arc::new(ReadsSettings {
            inner: w.source.clone(),
            db: w.db.clone(),
        }),
        clock: w.clock.clone(),
        probe: w.probe.clone(),
        events: w.events.clone(),
        judge: w.judge.clone(),
        flights: w.flights.clone(),
    }));
    // A deadlock blocks its thread for good, so the use cases run on their own thread and the test waits a while.
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap_or_else(|e| panic!("{e}"));
        runtime.block_on(async {
            let id = ok(watch.add_item(new_item(None), None).await);
            let _report = ok(watch.find_offers(&id).await);
            drop(ok(watch.manual_searches(&id)));
        });
        tx.send(()).ok();
    });
    assert!(
        rx.recv_timeout(std::time::Duration::from_secs(10)).is_ok(),
        "a use case waited on the database it was holding"
    );
}

#[tokio::test]
async fn a_new_item_is_not_due_for_the_weekly_search_it_just_had() {
    use kernel::DAY_MS;
    let w = world();
    w.source.script(URL, 1, [read(428_900)]);
    // Adding searches the other stores at once (the shell spawns it); the scheduler must not search it a second time
    // while that runs, which doubled every store request after adding.
    ok(w.watch.add_item(new_item(None), None).await);
    assert_eq!(ok(w.watch.search_due().await), None, "added today");
    w.clock.advance(8 * DAY_MS);
    assert!(ok(w.watch.search_due().await).is_some(), "a week later");
}
