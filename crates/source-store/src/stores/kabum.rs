//! Kabum: product pages are JSON-LD (read by the pipeline); search is `/busca/<words>`, whose results are in the
//! page's `__NEXT_DATA__`. It does not index EAN, so it is searched by model code and title (docs/spikes.md, S6).

use serde_json::Value;
use watch::{Candidate, CheckOutcome, SearchOutcome, SearchQuery};

use super::{StoreAdapter, is_host};
use crate::{html, page::Page, price::money};

const HOST: &str = "kabum.com.br";

/// kabum.com.br.
pub struct Kabum;

impl StoreAdapter for Kabum {
    fn name(&self) -> Option<&str> {
        Some("Kabum")
    }

    fn handles(&self, host: &str) -> bool {
        is_host(host, HOST)
    }

    fn extract(&self, _page: &Page<'_>) -> Option<CheckOutcome> {
        None
    }

    fn search_host(&self) -> Option<&str> {
        Some(HOST)
    }

    fn search_url(&self, query: &SearchQuery) -> Option<String> {
        if matches!(query, SearchQuery::Gtin(_)) {
            return None;
        }
        let slug: String = query
            .text()
            .to_lowercase()
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '.' {
                    c
                } else {
                    '-'
                }
            })
            .collect();
        Some(format!(
            "https://www.{HOST}/busca/{}",
            slug.trim_matches('-')
        ))
    }

    fn search_results(&self, page: &Page<'_>) -> Option<SearchOutcome> {
        let data: Value =
            serde_json::from_str(html::scripts(page.body, "__NEXT_DATA__").first()?).ok()?;
        let list = data
            .pointer("/props/pageProps/data/catalogServer/data")
            .and_then(Value::as_array)
            .map(Vec::as_slice)
            .unwrap_or_default();
        Some(SearchOutcome::Found(
            list.iter()
                .filter_map(|p| {
                    Some(Candidate {
                        url: format!("https://www.{HOST}/produto/{}", p["code"].as_u64()?),
                        host: HOST.into(),
                        store: String::new(),
                        title: p["name"].as_str()?.trim().to_owned(),
                        // The cash (Pix) price, the one the product page's JSON-LD gives.
                        price_minor: money(&p["priceWithDiscount"], "BRL")
                            .or_else(|| money(&p["price"], "BRL"))
                            .map(|m| m.minor),
                        seller: p["sellerName"].as_str().map(str::to_owned),
                    })
                })
                .collect(),
        ))
    }
}
