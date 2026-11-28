//! A user's journey on real stores, through the same use cases the app's commands call: preview a link, add it,
//! search the other stores, accept what is proven the same, check again, and the cases that must fail politely.
//! Ignored by default and gentle (`Polite`, one request at a time per store):
//! `BAIXOU_DATA_DIR=<folder> cargo test -p baixou --test journey -- --ignored --nocapture`, then open the app on
//! that folder to see the result. `BAIXOU_JOURNEY_URLS` (comma-separated) replaces the default products.

use std::sync::Arc;

use kernel::{BoxFuture, Clock, SystemClock};
use source_flights::GoogleFlights;
use source_store::{StoreSource, TcpProbe};
use storage_sqlite::Database;
use watch::{
    Candidate, CheckOutcome, EventSink, MatchJudge, NewItem, Opinion, Polite, Ports, Seed, Watch,
    WatchEvent,
};

struct Quiet;
impl EventSink for Quiet {
    fn publish(&self, _event: WatchEvent) {}
}
struct NoJudge;
impl MatchJudge for NoJudge {
    fn opinion<'a>(&'a self, _: Seed<'a>, _: &'a Candidate) -> BoxFuture<'a, Option<Opinion>> {
        Box::pin(async { None })
    }
}

const PRODUCTS: &[&str] = &[
    "https://www.kabum.com.br/produto/938272/samsung-galaxy-buds3-fe-fone-de-ouvido-sem-fio-cancelamento-ativo-de-ruido-galaxy-ai-preto",
    "https://www.kabum.com.br/produto/715966/monitor-gamer-samsung-odyssey-g5-32-qhd-165hz-1ms-freesync-hdmi-e-dp-preto-ls32cg552elmzd",
    "https://shop.samsung.com/br/soundbar-serie-q-hw-q600h-312-canais-subwoofer-2026/p?idsku=14872",
    "https://www.amazon.com.br/dp/B0FPGF9J2J",
];

fn reais(minor: i64) -> String {
    format!("R$ {},{:02}", minor / 100, minor % 100)
}

#[tokio::test]
#[ignore = "talks to real stores, slowly"]
async fn a_user_adds_real_products_and_finds_them_elsewhere() {
    let _ = tracing_subscriber::fmt()
        .with_env_filter("info,wreq=warn,hyper=warn")
        .try_init();
    let dir = std::env::var_os("BAIXOU_DATA_DIR")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| {
            std::env::temp_dir().join(format!("baixou-journey-{}", kernel::new_id()))
        });
    let db = Arc::new(Database::open(&dir.join("baixou.sqlite")).unwrap_or_else(|e| panic!("{e}")));
    let clock = Arc::new(SystemClock);
    let watch = Watch::new(Ports {
        storage: db.clone(),
        source: Arc::new(Polite::new(
            StoreSource::new().unwrap_or_else(|e| panic!("{e}")),
        )),
        clock: clock.clone(),
        probe: Arc::new(TcpProbe),
        events: Arc::new(Quiet),
        judge: Arc::new(NoJudge),
        flights: Arc::new(Polite::new(
            GoogleFlights::new().unwrap_or_else(|e| panic!("{e}")),
        )),
    });
    let urls: Vec<String> = std::env::var("BAIXOU_JOURNEY_URLS")
        .map(|v| v.split(',').map(str::to_owned).collect())
        .unwrap_or_else(|_| PRODUCTS.iter().map(|u| (*u).to_owned()).collect());

    for url in &urls {
        println!("\n=== {url}");
        let preview = match watch.preview_link(url).await {
            Ok(p) => p,
            Err(e) => {
                println!("PREVIEW error {}", e.code());
                continue;
            }
        };
        let CheckOutcome::Read { price, listing, .. } = &preview.outcome else {
            println!(
                "PREVIEW {} → {:?} (not added)",
                preview.store,
                preview.outcome.kind()
            );
            continue;
        };
        let name = listing
            .title
            .clone()
            .unwrap_or_else(|| preview.store.clone());
        println!(
            "PREVIEW {} · {} · {}",
            preview.store,
            reais(price.minor),
            name
        );
        let target = price.minor * 9 / 10 / 100 * 100;
        let id = match watch
            .add_item(
                NewItem {
                    url: url.clone(),
                    name,
                    target_minor: Some(target),
                    interval_minutes: 360,
                },
                Some(preview),
            )
            .await
        {
            Ok(id) => id,
            Err(e) => {
                println!("ADD error {}", e.code());
                continue;
            }
        };
        let report = watch
            .find_offers(&id)
            .await
            .unwrap_or_else(|e| panic!("{e}"));
        println!(
            "SEARCH stores={} found={} same={}",
            report.stores, report.found, report.same
        );
        let detail = db
            .item_detail(&id, clock.now_ms())
            .ok()
            .flatten()
            .unwrap_or_else(|| panic!("no detail"));
        for c in &detail.candidates {
            println!(
                "  {:<9} {:<8} {:<11} {:<40} {}",
                c.verdict,
                c.store,
                c.price.map(reais).unwrap_or_default(),
                c.reasons.join(","),
                c.title.chars().take(90).collect::<String>()
            );
        }
        // What the review card ticks: the cheapest proven result of each store (the user confirms it).
        let mut picks: Vec<&storage_sqlite::CandidateView> = Vec::new();
        for c in detail.candidates.iter().filter(|c| c.verdict == "same") {
            match picks.iter_mut().find(|p| p.store == c.store) {
                Some(p) if c.price.unwrap_or(i64::MAX) < p.price.unwrap_or(i64::MAX) => *p = c,
                Some(_) => {}
                None => picks.push(c),
            }
        }
        for c in picks {
            match watch.accept_candidate(&id, &c.id).await {
                Ok(_) => println!("ACCEPTED {} {}", c.store, c.url),
                Err(e) => println!("ACCEPT {} error {}", c.store, e.code()),
            }
        }
        let after = db
            .item_detail(&id, clock.now_ms())
            .ok()
            .flatten()
            .unwrap_or_else(|| panic!("no detail"));
        println!(
            "OFFERS {} · best {} · {}",
            after.offers.len(),
            after.summary.price.map(reais).unwrap_or_default(),
            after
                .offers
                .iter()
                .map(|o| format!("{} {}", o.store, o.price.map(reais).unwrap_or_default()))
                .collect::<Vec<_>>()
                .join(" | ")
        );
    }

    println!("\n=== cases that must fail politely");
    for url in [
        "https://produto.mercadolivre.com.br/MLB-3846216473-console-playstation-5-slim-_JM",
        "https://www.kabum.com.br/",
        "not a link",
    ] {
        match watch.preview_link(url).await {
            Ok(p) => println!("PREVIEW {url} → {} {:?}", p.store, p.outcome.kind()),
            Err(e) => println!("PREVIEW {url} → error {}", e.code()),
        }
    }
    if let Some(first) = db.watchlist(clock.now_ms()).unwrap_or_default().last() {
        match watch.add_offer(&first.id, &first.url, None).await {
            Ok(_) => println!("DUPLICATE was accepted (bug)"),
            Err(e) => println!("DUPLICATE → error {}", e.code()),
        }
    }
    println!("\nDATA {}", dir.display());
}
