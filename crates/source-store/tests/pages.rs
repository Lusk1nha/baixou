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
        vec![
            "amazon.com.br",
            "kabum.com.br",
            "pelando.com.br",
            "shop.samsung.com",
            "pichau.com.br",
            "terabyteshop.com.br",
            "carrefour.com.br"
        ]
    );
}

#[test]
fn stores_that_block_search_get_a_page_to_open_by_hand() {
    let found = StoreRegistry::default().manual_searches("ps5 slim digital 825gb");
    let urls: Vec<(&str, &str)> = found
        .iter()
        .map(|m| (m.host.as_str(), m.url.as_str()))
        .collect();
    assert_eq!(
        urls,
        vec![
            (
                "amazon.com.br",
                "https://www.amazon.com.br/s?k=ps5+slim+digital+825gb"
            ),
            (
                "mercadolivre.com.br",
                "https://lista.mercadolivre.com.br/ps5-slim-digital-825gb"
            ),
            (
                "pelando.com.br",
                "https://www.pelando.com.br/busca/ps5%20slim%20digital%20825gb"
            ),
            (
                "magazineluiza.com.br",
                "https://www.magazineluiza.com.br/busca/ps5%20slim%20digital%20825gb/"
            ),
            (
                "casasbahia.com.br",
                "https://www.casasbahia.com.br/ps5%20slim%20digital%20825gb/b"
            ),
        ]
    );
    assert_eq!(found[3].store, "Magazine Luiza");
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

/// A store with no adapter search (S7): home page → search address → product links → product pages.
mod generic {
    use std::time::Duration;

    use kernel::BoxFuture;
    use source_store::{Fetcher, Response, StoreRegistry, StoreSource};
    use watch::{PriceSource, SearchOutcome, SearchQuery};

    fn product(name: &str, gtin: &str, price: &str) -> String {
        format!(
            r#"<script type="application/ld+json">{{"@type":"Product","name":"{name}","gtin13":"{gtin}",
            "offers":{{"@type":"Offer","price":"{price}","priceCurrency":"BRL","availability":"http://schema.org/InStock"}}}}</script>"#
        )
    }

    struct Shop;
    impl Fetcher for Shop {
        fn name(&self) -> &'static str {
            "shop"
        }
        fn get<'a>(&'a self, url: &'a str) -> BoxFuture<'a, Option<Response>> {
            let body = match url {
                "https://loja.com.br/" => r#"<script type="application/ld+json">{"potentialAction":{"@type":"SearchAction","target":"https://loja.com.br/busca?str={search_term}"}}</script>"#.to_owned(),
                u if u.starts_with("https://loja.com.br/busca?str=") => r#"
                    <a href="/produto/1/ssd-kingston-nv3-1tb-nvme">a</a>
                    <a href="/produto/2/ssd-adata-legend-1tb-nvme">b</a>"#.to_owned(),
                "https://loja.com.br/produto/1/ssd-kingston-nv3-1tb-nvme" => product("SSD Kingston NV3 1TB", "0740617344790".trim_start_matches('0'), "1199.90"),
                "https://loja.com.br/produto/2/ssd-adata-legend-1tb-nvme" => product("SSD Adata Legend 1TB", "4711085937841", "1299.90"),
                other => panic!("unexpected {other}"),
            };
            let url = url.to_owned();
            Box::pin(async move {
                Some(Response {
                    status: 200,
                    final_url: url,
                    body,
                })
            })
        }
    }

    fn source() -> StoreSource {
        StoreSource::with(vec![Box::new(Shop)], StoreRegistry::default()).with_gap(Duration::ZERO)
    }

    #[tokio::test]
    async fn a_title_search_reads_the_best_product_pages() {
        let SearchOutcome::Found(found) = source()
            .search("loja.com.br", &SearchQuery::Title("ssd nvme 1tb".into()), 1)
            .await
        else {
            panic!("not found")
        };
        let titles: Vec<_> = found
            .iter()
            .map(|c| (c.title.as_str(), c.price_minor))
            .collect();
        assert_eq!(
            titles,
            vec![
                ("SSD Kingston NV3 1TB", Some(119_990)),
                ("SSD Adata Legend 1TB", Some(129_990))
            ]
        );
    }

    #[tokio::test]
    async fn a_barcode_search_keeps_only_the_pages_that_show_that_barcode() {
        let SearchOutcome::Found(found) = source()
            .search("loja.com.br", &SearchQuery::Gtin("4711085937841".into()), 1)
            .await
        else {
            panic!("not found")
        };
        let titles: Vec<_> = found.iter().map(|c| c.title.as_str()).collect();
        assert_eq!(titles, vec!["SSD Adata Legend 1TB"]);
    }

    #[test]
    fn a_watched_host_is_searchable_but_a_store_that_blocks_the_app_is_not() {
        let source = source();
        assert!(source.can_search("loja.com.br"));
        assert!(source.can_search("terabyteshop.com.br"));
        assert!(!source.can_search("mercadolivre.com.br"));
        assert!(!source.can_search("magazineluiza.com.br"));
    }
}

#[test]
fn a_category_page_is_not_a_product() {
    // Its JSON-LD lists the products on the page; the first one's price must not become the item's.
    let out = read(
        "kabum-category.html",
        "https://www.kabum.com.br/gamer/nintendo",
    );
    assert!(matches!(out, CheckOutcome::PriceNotFound(_)), "got {out:?}");
}

#[test]
fn a_product_page_that_sends_you_to_the_offers_page_is_gone() {
    let page = |final_url| Page {
        status: 200,
        requested: "https://shop.samsung.com/br/galaxy-s25-512gb/p",
        final_url,
        body: "<html><head><title>Ofertas</title></head><body></body></html>",
    };
    let registry = StoreRegistry::default();
    assert!(matches!(
        read_page(&registry, &page("https://www.samsung.com/br/offer/deals/")),
        CheckOutcome::Gone
    ));
    // the same page, even with another query, without a price is not "gone"
    assert!(matches!(
        read_page(
            &registry,
            &page("https://shop.samsung.com/br/galaxy-s25-512gb/p?skuId=1")
        ),
        CheckOutcome::PriceNotFound(_)
    ));
}

#[test]
fn a_kindle_edition_is_read_from_its_price_label() {
    // 2026-11-28: the page showed R$ 34,91 and the form-based read said "price not found".
    let CheckOutcome::Read { price, listing, .. } = read(
        "amazon-kindle.html",
        "https://www.amazon.com.br/dp/B07V8LHWZ5",
    ) else {
        panic!("not read")
    };
    assert_eq!(price, brl(3_491));
    assert!(
        listing
            .title
            .is_some_and(|t| t.starts_with("Hábitos Atômicos"))
    );
}

#[test]
fn pelando_search_gives_store_links_live_deals_first_and_only_where_baixou_can_read() {
    // Saved from pelando.com.br/busca/ps5%20slim on 2026-11-28 (docs/spikes.md, S8), trimmed to six deals.
    let found = search(
        "pelando-search.html",
        "https://www.pelando.com.br/busca/ps5%20slim",
    );
    let got: Vec<(&str, Option<i64>, &str)> = found
        .iter()
        .map(|c| (c.host.as_str(), c.price_minor, c.title.as_str()))
        .collect();
    // Dropped: the discussion, the `a.co` and `s.shopee` short links, the Mercado Livre deal (unsupported store).
    assert_eq!(
        got,
        vec![
            (
                "kabum.com.br",
                Some(35_900),
                "Controle Access Sony PS5 Slim Pro Sem Fio Branco"
            ),
            // Expired: no price, the real one is read on accept.
            ("kabum.com.br", None, "Kingston NV3 SSD 1TB NVMe PCIe 4.0"),
        ]
    );
    assert_eq!(found[0].store, "Kabum");
}

#[test]
fn pelando_is_searched_in_free_text_only_and_has_a_button() {
    let registry = StoreRegistry::default();
    let pelando = registry.for_host("pelando.com.br");
    assert_eq!(
        pelando.search_url(&watch::SearchQuery::Title("ps5 slim".into())),
        Some("https://www.pelando.com.br/busca/ps5%20slim".into())
    );
    assert_eq!(
        pelando.search_url(&watch::SearchQuery::Gtin("123".into())),
        None
    );
    assert!(
        registry
            .manual_searches("ps5 slim")
            .iter()
            .any(|m| m.host == "pelando.com.br"
                && m.url == "https://www.pelando.com.br/busca/ps5%20slim")
    );
}
