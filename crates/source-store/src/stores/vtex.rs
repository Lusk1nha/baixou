//! VTEX stores (Samsung and many Brazilian shops): product pages are JSON-LD; the public catalog API searches by
//! EAN exactly (docs/spikes.md, S6). One adapter per VTEX store is one line in the registry.

use serde_json::Value;
use watch::{Candidate, CheckOutcome, SearchOutcome, SearchQuery};

use super::{StoreAdapter, encode_query, is_host};
use crate::{page::Page, price::money};

/// A VTEX store: display name, host and the path its storefront lives under (`/br` for Samsung).
pub struct Vtex {
    name: &'static str,
    host: &'static str,
    base: &'static str,
}

impl Vtex {
    /// A VTEX store.
    #[must_use]
    pub const fn new(name: &'static str, host: &'static str, base: &'static str) -> Self {
        Self { name, host, base }
    }
}

impl StoreAdapter for Vtex {
    fn name(&self) -> Option<&str> {
        Some(self.name)
    }

    fn handles(&self, host: &str) -> bool {
        is_host(host, self.host)
    }

    fn extract(&self, _page: &Page<'_>) -> Option<CheckOutcome> {
        None
    }

    fn search_host(&self) -> Option<&str> {
        Some(self.host)
    }

    /// EAN first (exact); then the cleaned title as a full-text search (`ft=`), which lists bundles too, left to the
    /// matching policy's veto. Needed since Amazon's search closed (2026-11-28): a Kabum page has no EAN. The
    /// catalog API answers 400 to `+` for spaces, so they are `%20` here.
    fn search_url(&self, query: &SearchQuery) -> Option<String> {
        let api = format!(
            "https://{}{}/api/catalog_system/pub/products/search",
            self.host, self.base
        );
        match query {
            SearchQuery::Gtin(ean) => ean
                .bytes()
                .all(|b| b.is_ascii_digit())
                .then(|| format!("{api}?fq=alternateIds_Ean:{ean}")),
            SearchQuery::Title(text) => Some(format!(
                "{api}?ft={}",
                encode_query(text).replace('+', "%20")
            )),
            SearchQuery::Model(_) => None,
        }
    }

    fn search_results(&self, page: &Page<'_>) -> Option<SearchOutcome> {
        let products: Vec<Value> = serde_json::from_str(page.body).ok()?;
        Some(SearchOutcome::Found(
            products
                .iter()
                .filter_map(|p| {
                    // `link` points at the account's own host (shop.samsung.com.br); the storefront URL is built.
                    let slug = p["linkText"].as_str()?;
                    let price = p
                        .pointer("/items/0/sellers")
                        .and_then(Value::as_array)
                        .into_iter()
                        .flatten()
                        .map(|s| &s["commertialOffer"])
                        .filter(|o| o["AvailableQuantity"].as_i64().unwrap_or(0) > 0)
                        .filter_map(|o| money(&o["Price"], "BRL"))
                        .map(|m| m.minor)
                        .min();
                    Some(Candidate {
                        url: format!("https://{}{}/{slug}/p", self.host, self.base),
                        host: self.host.into(),
                        store: String::new(),
                        title: p["productName"].as_str()?.trim().to_owned(),
                        price_minor: price,
                        seller: None,
                    })
                })
                .collect(),
        ))
    }
}
