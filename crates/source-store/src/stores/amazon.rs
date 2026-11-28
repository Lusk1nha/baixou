//! Amazon has no JSON-LD; the buy box carries the price, and its bot page answers 200 (docs/spikes.md, S1/S2).

use watch::{Candidate, CheckOutcome, Listing, SearchOutcome, SearchQuery};

use super::{StoreAdapter, encode_query};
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

    fn manual_search(&self) -> Option<(&str, &str)> {
        Some((HOST, "https://www.amazon.com.br/s?k={plus}"))
    }

    fn search_host(&self) -> Option<&str> {
        Some(HOST)
    }

    /// EAN finds the exact product; a model code alone returns accessories, so it is not asked (S6).
    fn search_url(&self, query: &SearchQuery) -> Option<String> {
        match query {
            SearchQuery::Gtin(text) | SearchQuery::Title(text) => {
                Some(format!("https://www.{HOST}/s?k={}", encode_query(text)))
            }
            SearchQuery::Model(_) => None,
        }
    }

    fn search_results(&self, page: &Page<'_>) -> Option<SearchOutcome> {
        if page.body.contains("validateCaptcha") {
            return Some(SearchOutcome::Blocked {
                signal: "amazon_bot_page".into(),
            });
        }
        if !page.body.contains("s-search-result") && !page.body.contains("s-result-list") {
            return None;
        }
        Some(SearchOutcome::Found(search_results(page.body)))
    }
}

const HOST: &str = "amazon.com.br";
const RESULT: &str = "data-component-type=\"s-search-result\"";

/// Result blocks in page order, sponsored ones left out.
fn search_results(page: &str) -> Vec<Candidate> {
    let starts: Vec<usize> = page.match_indices(RESULT).map(|(i, _)| i).collect();
    starts
        .iter()
        .enumerate()
        .filter_map(|(n, &at)| {
            let tag_start = page[..at].rfind('<')?;
            let tag = &page[tag_start..at + page[at..].find('>')?];
            if tag.contains("AdHolder") {
                return None;
            }
            let asin = tag.split("data-asin=\"").nth(1)?.split('"').next()?;
            let block = &page[at..starts.get(n + 1).copied().unwrap_or(page.len())];
            let h2 = &block[block.find("<h2")?..];
            let h2_tag = &h2[..h2.find('>')?];
            let title = h2_tag
                .split("aria-label=\"")
                .nth(1)
                .and_then(|r| r.split('"').next())
                .map(html::decode)
                .or_else(|| html::text_after(h2, "<span").map(html::decode))
                .filter(|t| !t.is_empty() && !t.starts_with("Anúncio patrocinado"))?;
            Some(Candidate {
                url: format!("https://www.{HOST}/dp/{asin}"),
                host: HOST.into(),
                store: String::new(),
                title,
                price_minor: html::text_after(block, "class=\"a-offscreen\"")
                    .and_then(|t| money_text(&html::decode(t), "BRL"))
                    .map(|m| m.minor),
                seller: None,
            })
        })
        .collect()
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
    })
    .or_else(|| {
        // Kindle editions have no add-to-cart form: the price to pay is in an accessibility label,
        // "R$ 34,91 com 18 por cento de desconto".
        let label = html::text_after(page, "apex-pricetopay-accessibility-label\"")?;
        let label = html::decode(label);
        money_text(label.split(" com ").next()?, currency)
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
