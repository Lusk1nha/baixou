//! The real engine end to end: the same wiring as the app (file database, `Polite` + `StoreSource`), against the
//! local fake store and one real store. Ignored by default; run by hand with `pnpm fake-store` up:
//! `cargo test -p baixou --test engine -- --ignored --nocapture`. Prints the DTOs the frontend receives.
//! With `BAIXOU_JUDGE_MODEL` set, the local Ollama model judges the probable candidates of the real search.

use std::{sync::Arc, time::Duration};

use judge_llm::LlmJudge;
use kernel::{BoxFuture, Clock, SystemClock};
use source_flights::GoogleFlights;
use source_store::{StoreSource, TcpProbe};
use storage_sqlite::Database;
use watch::{
    Candidate, EventSink, MatchJudge, NewFlight, NewItem, Opinion, Polite, Ports, Seed, Trip,
    Watch, WatchEvent,
};

struct Quiet;

impl EventSink for Quiet {
    fn publish(&self, _event: WatchEvent) {}
}

/// The judge turned off.
struct NoJudge;

impl MatchJudge for NoJudge {
    fn opinion<'a>(&'a self, _: Seed<'a>, _: &'a Candidate) -> BoxFuture<'a, Option<Opinion>> {
        Box::pin(async { None })
    }
}

#[tokio::test]
#[ignore = "needs `pnpm fake-store` and the network"]
async fn fake_store_and_a_real_store_end_to_end() {
    let _ = tracing_subscriber::fmt()
        .with_env_filter("debug,wreq=info,hyper=info,rustls=info")
        .try_init();
    // BAIXOU_DATA_DIR keeps the database (to open it in the app afterwards); otherwise a temporary one is removed.
    let keep = std::env::var_os("BAIXOU_DATA_DIR");
    let dir = keep.clone().map_or_else(
        || std::env::temp_dir().join(format!("baixou-e2e-{}", kernel::new_id())),
        std::path::PathBuf::from,
    );
    let db = Arc::new(Database::open(&dir.join("baixou.sqlite")).unwrap_or_else(|e| panic!("{e}")));
    let source = Polite::with_gap(
        StoreSource::new().unwrap_or_else(|e| panic!("{e}")),
        Duration::from_secs(1),
        Duration::ZERO,
    );
    let clock = Arc::new(SystemClock);
    let watch = Watch::new(Ports {
        storage: db.clone(),
        source: Arc::new(source),
        clock: clock.clone(),
        probe: Arc::new(TcpProbe),
        events: Arc::new(Quiet),
        judge: match std::env::var("BAIXOU_JUDGE_MODEL") {
            Ok(model) => Arc::new(
                LlmJudge::new("http://localhost:11434/v1", &model, None)
                    .unwrap_or_else(|e| panic!("{e:?}")),
            ),
            Err(_) => Arc::new(NoJudge),
        },
        flights: Arc::new(Polite::new(
            GoogleFlights::new().unwrap_or_else(|e| panic!("{e}")),
        )),
    });
    let ok = |r: watch::Result<String>| r.unwrap_or_else(|e| panic!("{e}"));

    let fake = |path: &str| format!("http://127.0.0.1:4545{path}");
    let new = |url: String, target| NewItem {
        url,
        name: "Console de teste".into(),
        target_minor: target,
        interval_minutes: 360,
    };
    let console = ok(watch
        .add_item(new(fake("/p/console"), Some(450_000)), None)
        .await);
    for _ in 0..3 {
        watch
            .check_item(&console)
            .await
            .unwrap_or_else(|e| panic!("{e}"));
    }
    // A second store for the same item (D15): the fake store's other product stands in for it.
    ok(watch
        .add_offer(&console, &fake("/p/fone"), None)
        .await
        .map(|added| added.offer_id));
    for path in [
        "/sem-preco",
        "/bloqueado",
        "/captcha",
        "/sumiu",
        "/redireciona",
        "/sem-estoque",
    ] {
        let p = watch
            .preview_link(&fake(path))
            .await
            .unwrap_or_else(|e| panic!("{e}"));
        println!(
            "preview {path:<13} rung {} -> {:?}",
            p.rung,
            p.outcome.kind()
        );
    }
    let kabum = "https://www.kabum.com.br/produto/989702/console-sony-playstation-5-ssd-825gb-controle-sem-fio-dualsense-2-jogos-digitais-edicao-digital";
    let real = ok(watch
        .add_item(
            NewItem {
                name: "Console Sony PlayStation 5 Slim Digital 825GB".into(),
                ..new(kabum.into(), None)
            },
            None,
        )
        .await);
    // Discovery (Phase 6): the Kabum page has no EAN or model code, so this is one title search per other store.
    let report = watch
        .find_offers(&real)
        .await
        .unwrap_or_else(|e| panic!("{e}"));
    println!("SEARCH {report:?}");

    // Flights (Phase 7, exact dates): the owner's trip through the picked airports' codes (spike S8): out 4 Feb, back
    // 10 Feb 2027, one day of slack either side, leaving after 18h.
    let flight = watch
        .add_flight(
            NewFlight::around(
                Trip {
                    origin: "São Paulo (GRU)".into(),
                    destination: "Calama (CJC)".into(),
                    depart_date: "2027-02-04".into(),
                    return_date: Some("2027-02-10".into()),
                    flex_days: 1,
                    depart_after: Some("18:00".into()),
                    passengers: 1,
                },
                clock.now_ms(),
            )
            .unwrap_or_else(|e| panic!("{e}")),
        )
        .unwrap_or_else(|e| panic!("{e}"));
    watch
        .check_flight(&flight)
        .await
        .unwrap_or_else(|e| panic!("{e}"));

    let now = clock.now_ms();
    let json = |v: &dyn erased::Json| v.json();
    println!("FLIGHTS {}", json(&db.flights(now).unwrap_or_default()));
    println!(
        "FLIGHT {}",
        json(&db.flight_detail(&flight, now).ok().flatten())
    );
    println!("WATCHLIST {}", json(&db.watchlist(now).unwrap_or_default()));
    println!(
        "DETAIL {}",
        json(&db.item_detail(&console, now).ok().flatten())
    );
    println!(
        "DETAIL_REAL {}",
        json(&db.item_detail(&real, now).ok().flatten())
    );
    println!("ALERTS {}", json(&db.alerts_feed().unwrap_or_default()));
    println!("STORES {}", json(&db.stores(now).unwrap_or_default()));
    println!("DIAGNOSTICS {}", json(&db.diagnostics().ok()));
    if keep.is_none() {
        let _ = std::fs::remove_dir_all(dir);
    }
}

mod erased {
    pub trait Json {
        fn json(&self) -> String;
    }
    impl<T: serde::Serialize> Json for T {
        fn json(&self) -> String {
            serde_json::to_string(self).unwrap_or_default()
        }
    }
}
