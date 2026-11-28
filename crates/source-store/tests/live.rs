//! Live check against the users' real stores. Ignored by default: run by hand with
//! `cargo test -p source-store --test live -- --ignored --nocapture`, and never in a loop (be gentle with stores).

use source_store::{StoreSource, TcpProbe};
use watch::{CheckOutcome, NetworkProbe, PriceSource};

#[tokio::test]
#[ignore = "touches real stores"]
async fn real_stores_answer_as_the_spikes_found() {
    assert!(TcpProbe.is_online().await, "the probe sees the internet");
    let source = StoreSource::new().unwrap_or_else(|e| panic!("{e}"));
    let pages = [
        (
            "https://www.kabum.com.br/produto/989702/console-sony-playstation-5-ssd-825gb-controle-sem-fio-dualsense-2-jogos-digitais-edicao-digital",
            1,
        ),
        (
            "https://shop.samsung.com/br/soundbar-serie-q-hw-q600h-312-canais-subwoofer-2026/p?idsku=14872",
            1,
        ),
        ("https://www.amazon.com.br/dp/B0FPGF9J2J", 2),
        ("https://produto.mercadolivre.com.br/MLB-8017054180", 2),
    ];
    for (url, rung) in pages {
        let outcome = source.fetch(url, rung).await;
        let summary = match &outcome {
            CheckOutcome::Read { price, listing, .. } => {
                format!("read {} {:?}", price.minor, listing.title)
            }
            other => format!("{other:?}"),
        };
        println!("rung {rung} {url}\n  -> {summary}");
        tokio::time::sleep(std::time::Duration::from_secs(3)).await;
    }
}

#[tokio::test]
#[ignore = "touches pelando.com.br"]
async fn pelando_search_answers_at_rung_one() {
    use watch::{SearchOutcome, SearchQuery};
    let source = StoreSource::new().unwrap_or_else(|e| panic!("{e}"));
    let query = SearchQuery::Title("ssd kingston nv3 1tb".into());
    let outcome = source.search("pelando.com.br", &query, 1).await;
    let SearchOutcome::Found(found) = outcome else {
        panic!("{outcome:?}")
    };
    for c in &found {
        println!("{} {:?} {} {}", c.store, c.price_minor, c.title, c.url);
    }
    assert!(!found.is_empty());
}
