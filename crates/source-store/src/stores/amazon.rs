//! Amazon has no JSON-LD; the buy box carries the price, and its bot page answers 200 (docs/spikes.md, S1/S2).

use watch::{CheckOutcome, Listing};

use super::StoreAdapter;
use crate::{html, page::Page, price::money_text};

/// amazon.com.br (and other Amazon domains).
pub struct Amazon;

impl StoreAdapter for Amazon {
    fn name(&self) -> Option<&str> {
        Some("Amazon")
    }

    fn handles(&self, host: &str) -> bool {
        host.starts_with("amazon.")
    }

    fn extract(&self, page: &Page<'_>) -> Option<CheckOutcome> {
        if page.body.contains("validateCaptcha") {
            return Some(CheckOutcome::Blocked {
                signal: "amazon_bot_page".into(),
            });
        }
        extract(page.body)
    }
}

/// `None` when the page is not an Amazon product page.
fn extract(page: &str) -> Option<CheckOutcome> {
    let title = html::text_after(page, "id=\"productTitle\"")
        .map(html::decode)
        .filter(|t| !t.is_empty())?;
    let listing = Listing {
        title: Some(title),
        image_url: html::og(page, "image").or_else(|| {
            html::attr_of(page, "id=\"landingImage\"", "data-old-hires").map(str::to_owned)
        }),
        ..Listing::default()
    };
    let availability = page
        .find("id=\"availability\"")
        .map(|at| {
            html::decode(&strip_tags(
                &page[at..].chars().take(600).collect::<String>(),
            ))
        })
        .unwrap_or_default()
        .to_lowercase();
    if availability.contains("indisponível") || availability.contains("não disponível") {
        return Some(CheckOutcome::OutOfStock(listing));
    }
    // The add-to-cart form holds what the buyer pays for the selected offer; the twister data is the fallback.
    let currency = html::attr_of(
        page,
        "name=\"items[0.base][customerVisiblePrice][currencyCode]\"",
        "value",
    )
    .unwrap_or("BRL");
    let price = html::attr_of(
        page,
        "name=\"items[0.base][customerVisiblePrice][amount]\"",
        "value",
    )
    .and_then(|v| money_text(v, currency))
    .or_else(|| {
        let at = page.find("\"priceAmount\":")? + "\"priceAmount\":".len();
        let raw: String = page[at..]
            .chars()
            .take_while(|c| c.is_ascii_digit() || *c == '.')
            .collect();
        money_text(&raw, currency)
    });
    Some(match price {
        Some(price) => CheckOutcome::Read {
            price,
            list_price: None,
            listing,
        },
        None => CheckOutcome::PriceNotFound(listing),
    })
}

fn strip_tags(fragment: &str) -> String {
    let mut out = String::new();
    let mut in_tag = false;
    for c in fragment.chars() {
        match c {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    out
}
