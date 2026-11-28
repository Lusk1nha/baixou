//! Extraction from real pages saved during spikes S1/S2 (trimmed to the relevant parts).

use kernel::Money;
use source_store::{Page, StoreRegistry, read_page};
use watch::CheckOutcome;

fn read(file: &str, url: &str) -> CheckOutcome {
    let body = std::fs::read_to_string(format!(
        "{}/tests/fixtures/{file}",
        env!("CARGO_MANIFEST_DIR")
    ))
    .unwrap_or_else(|e| panic!("{file}: {e}"));
    read_page(
        &StoreRegistry::default(),
        &Page {
            status: 200,
            requested: url,
            final_url: url,
            body: &body,
        },
    )
}

fn brl(minor: i64) -> Money {
    Money::new(minor, "BRL")
}

#[test]
fn kabum_price_comes_from_json_ld() {
    let CheckOutcome::Read { price, listing, .. } =
        read("kabum.html", "https://www.kabum.com.br/produto/989702/x")
    else {
        panic!("not read")
    };
    assert_eq!(price, brl(428_900));
    assert!(
        listing
            .title
            .is_some_and(|t| t.starts_with("Console Sony PlayStation 5"))
    );
}

#[test]
fn samsung_takes_the_lowest_in_stock_offer_and_the_real_ean() {
    let url = "https://shop.samsung.com/br/soundbar-serie-q-hw-q600h-312-canais-subwoofer-2026/p?idsku=14872";
    let CheckOutcome::Read {
        price,
        list_price,
        listing,
    } = read("samsung.html", url)
    else {
        panic!("not read")
    };
    assert_eq!((price, list_price), (brl(256_405), Some(brl(269_900))));
    assert_eq!(
        listing.gtin.as_deref(),
        Some("08806099027193"),
        "the internal 00014872 is rejected"
    );
    assert_eq!(listing.mpn.as_deref(), Some("HW-Q600H/ZD"));
}

#[test]
fn amazon_reads_the_buy_box_price() {
    let CheckOutcome::Read { price, listing, .. } =
        read("amazon.html", "https://www.amazon.com.br/dp/B0FPGF9J2J")
    else {
        panic!("not read")
    };
    assert_eq!(price, brl(436_991));
    assert_eq!(
        listing.title.as_deref(),
        Some("PlayStation®5 Slim Digital 825GB – Pacote ASTRO BOT e Gran Turismo 7")
    );
}

#[test]
fn amazon_bot_page_is_blocked_even_with_status_200() {
    let outcome = read("amazon-bot.html", "https://www.amazon.com.br/dp/B0FPGF9J2J");
    assert_eq!(
        outcome,
        CheckOutcome::Blocked {
            signal: "amazon_bot_page".into()
        }
    );
}

#[test]
fn status_and_redirects_decide_before_the_body() {
    let page = |status, final_url| Page {
        status,
        requested: "https://loja.com.br/p/1",
        final_url,
        body: "",
    };
    assert_eq!(
        read_page(
            &StoreRegistry::default(),
            &page(404, "https://loja.com.br/p/1")
        ),
        CheckOutcome::Gone
    );
    assert_eq!(
        read_page(
            &StoreRegistry::default(),
            &page(403, "https://loja.com.br/p/1")
        ),
        CheckOutcome::Blocked {
            signal: "http_403".into()
        }
    );
    assert_eq!(
        read_page(
            &StoreRegistry::default(),
            &page(503, "https://loja.com.br/p/1")
        ),
        CheckOutcome::Network
    );
    assert_eq!(
        read_page(
            &StoreRegistry::default(),
            &page(200, "https://loja.com.br/")
        ),
        CheckOutcome::Gone,
        "redirected home"
    );
    let ml = "https://www.mercadolivre.com.br/gz/account-verification?go=x";
    assert_eq!(
        read_page(&StoreRegistry::default(), &page(200, ml)),
        CheckOutcome::Blocked {
            signal: "login_wall".into()
        }
    );
    let none = read_page(
        &StoreRegistry::default(),
        &Page {
            status: 200,
            requested: "https://a.com.br/p",
            final_url: "https://a.com.br/p",
            body: "<title>Oi</title>",
        },
    );
    assert!(matches!(none, CheckOutcome::PriceNotFound(l) if l.title.as_deref() == Some("Oi")));
}

// Search result pages saved during spike S6 (Phase 6 discovery).

fn search(file: &str, url: &str) -> Vec<watch::Candidate> {
    let body = std::fs::read_to_string(format!(
        "{}/tests/fixtures/{file}",
        env!("CARGO_MANIFEST_DIR")
    ))
    .unwrap_or_else(|e| panic!("{file}: {e}"));
    match source_store::read_search(
        &StoreRegistry::default(),
        &Page {
            status: 200,
            requested: url,
            final_url: url,
            body: &body,
        },
    ) {
        watch::SearchOutcome::Found(c) => c,
        other => panic!("{file}: {other:?}"),
    }
}

#[test]
fn amazon_search_lists_results_without_ads() {
    let found = search(
        "amazon-search.html",
        "https://www.amazon.com.br/s?k=HW-Q600H",
    );
    let first = &found[0];
    assert_eq!(first.url, "https://www.amazon.com.br/dp/B0H2N8RJWX");
    assert_eq!(
        first.title,
        "Soundbar Série Q HW-Q600H 3.1.2 canais Subwoofer 2026"
    );
    assert_eq!(
        (first.price_minor, first.store.as_str()),
        (Some(209_990), "Amazon")
    );
    assert!(found.iter().all(|c| !c.title.contains("patrocinado")));
    assert_eq!(found.len(), 6, "8 blocks, 2 of them sponsored");
}

#[test]
fn kabum_search_reads_next_data_with_seller_and_cash_price() {
    let found = search(
        "kabum-search.html",
        "https://www.kabum.com.br/busca/hw-q600h",
    );
    let first = &found[0];
    assert_eq!(first.url, "https://www.kabum.com.br/produto/1049647");
    assert!(first.title.starts_with("Soundbar Samsung Série Q HW-Q600H"));
    assert_eq!(
        (first.price_minor, first.store.as_str()),
        (Some(323_999), "Kabum")
    );
    assert_eq!(found[1].seller.as_deref(), Some("Magalu"));
}

#[test]
fn vtex_search_builds_the_storefront_url_and_takes_the_in_stock_price() {
    let url = "https://shop.samsung.com/br/api/catalog_system/pub/products/search?fq=alternateIds_Ean:8806095646763";
    let found = search("samsung-search.json", url);
    assert_eq!(
        found[0].url,
        "https://shop.samsung.com/br/galaxy-buds3-pro/p"
    );
    assert_eq!(
        (found[0].price_minor, found[0].store.as_str()),
        (Some(219_900), "Samsung")
    );
}

#[test]
fn an_akamai_interstitial_is_a_block_not_an_empty_search() {
    // What Amazon's search answered on 2026-11-28 at rungs 1 and 2 (trimmed): a proof-of-work page, no results.
    let body = r#"<html><head><meta http-equiv="refresh" content="5; URL='/s?k=x&bm-verify=AAQ'" /></head>
        <script>xhr.open("POST", "/_sec/verify?provider=interstitial", false);</script></html>"#;
    let page = Page {
        status: 200,
        requested: "https://www.amazon.com.br/s?k=x",
        final_url: "https://www.amazon.com.br/s?k=x",
        body,
    };
    assert_eq!(
        source_store::read_search(&StoreRegistry::default(), &page),
        watch::SearchOutcome::Blocked {
            signal: "challenge".into()
        }
    );
    assert!(matches!(
        read_page(&StoreRegistry::default(), &page),
        CheckOutcome::Blocked { .. }
    ));
}

#[test]
fn each_store_is_asked_only_what_it_can_answer() {
    use watch::SearchQuery::{Gtin, Model, Title};
    let registry = StoreRegistry::default();
    let url = |host: &str, q| registry.for_host(host).search_url(&q);
    assert_eq!(url("kabum.com.br", Gtin("7892509137195".into())), None);
    assert_eq!(
        url("kabum.com.br", Model("HW-Q600H".into())).as_deref(),
        Some("https://www.kabum.com.br/busca/hw-q600h")
    );
    assert_eq!(url("amazon.com.br", Model("SM-R630".into())), None);
    assert_eq!(
        url("amazon.com.br", Title("galaxy buds3 fe".into())).as_deref(),
        Some("https://www.amazon.com.br/s?k=galaxy+buds3+fe")
    );
    assert_eq!(
        url("shop.samsung.com", Title("galaxy buds3 fe".into())).as_deref(),
        Some(
            "https://shop.samsung.com/br/api/catalog_system/pub/products/search?ft=galaxy%20buds3%20fe"
        )
    );
    assert_eq!(url("shop.samsung.com", Model("SM-R420".into())), None);
    assert_eq!(
        registry.search_hosts(),
        vec!["amazon.com.br", "kabum.com.br", "shop.samsung.com"]
    );
}

#[tokio::test]
async fn a_mercado_livre_link_is_refused_without_a_request() {
    use kernel::BoxFuture;
    use source_store::{Fetcher, Response, StoreSource, UNSUPPORTED_STORE};
    use watch::PriceSource;

    struct NoRequests;
    impl Fetcher for NoRequests {
        fn name(&self) -> &'static str {
            "none"
        }
        fn get<'a>(&'a self, url: &'a str) -> BoxFuture<'a, Option<Response>> {
            panic!("requested {url}")
        }
    }
    let source = StoreSource::with(vec![Box::new(NoRequests)], StoreRegistry::default());
    let outcome = source
        .fetch(
            "https://produto.mercadolivre.com.br/MLB-3846216473-console-_JM",
            1,
        )
        .await;
    assert_eq!(
        outcome,
        CheckOutcome::Blocked {
            signal: UNSUPPORTED_STORE.into()
        }
    );
}
