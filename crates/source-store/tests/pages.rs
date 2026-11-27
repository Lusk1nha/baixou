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
