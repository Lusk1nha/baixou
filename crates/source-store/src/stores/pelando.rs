//! Pelando (community deals): a place to *find* store links, never a price source (docs/DECISIONS.md, D29). Its search
//! page carries the deals as JSON inside an `astro-island` (docs/spikes.md, S8); each deal with a store link becomes a
//! candidate whose page the person accepts and Baixou then reads in the store itself.

use serde_json::Value;
use watch::{Candidate, CheckOutcome, ProductLink, SearchOutcome, SearchQuery};

use super::{StoreAdapter, encode_query, is_host};
use crate::{html, page::Page, price::money};

const HOST: &str = "pelando.com.br";
const SEARCH: &str = "https://www.pelando.com.br/busca/";
/// Redirect hosts Pelando links through: the store behind them is unknown until it is fetched.
const SHORTENERS: [&str; 5] = [
    "a.co",
    "amzn.to",
    "s.shopee.com.br",
    "s.click.aliexpress.com",
    "bit.ly",
];

/// pelando.com.br.
pub struct Pelando;

impl StoreAdapter for Pelando {
    fn name(&self) -> Option<&str> {
        Some("Pelando")
    }

    fn handles(&self, host: &str) -> bool {
        is_host(host, HOST)
    }

    fn extract(&self, _page: &Page<'_>) -> Option<CheckOutcome> {
        None
    }

    /// The person's own button ("Ver no Pelando") in the item page; the shell hides it when the setting is off.
    fn manual_search(&self) -> Option<(&str, &str)> {
        Some((HOST, "https://www.pelando.com.br/busca/{q}"))
    }

    fn search_host(&self) -> Option<&str> {
        Some(HOST)
    }

    /// Free text only: a barcode finds nothing there.
    fn search_url(&self, query: &SearchQuery) -> Option<String> {
        (!matches!(query, SearchQuery::Gtin(_)))
            .then(|| format!("{SEARCH}{}", encode_query(query.text()).replace('+', "%20")))
    }

    fn search_results(&self, page: &Page<'_>) -> Option<SearchOutcome> {
        let props = html::attr_of(page.body, "initialQuery", "props")?;
        let data = untag(serde_json::from_str(&html::decode(props)).ok()?);
        let deals = data.pointer("/initialData/deals/deals")?.as_array()?;
        let mut found: Vec<Candidate> = Vec::new();
        // Live deals first: their price is today's. An expired deal still names a store page that usually lives on.
        for live in [true, false] {
            for deal in deals.iter().filter(|d| (d["status"] == "active") == live) {
                let Some(candidate) = candidate(deal, live) else {
                    continue;
                };
                // The same page is often posted many times, each with its own ad parameters.
                let page = |c: &Candidate| c.url.split('?').next().unwrap_or_default().to_owned();
                if !found.iter().any(|c| page(c) == page(&candidate)) {
                    found.push(candidate);
                }
            }
        }
        Some(SearchOutcome::Found(found))
    }
}

/// One deal as a candidate: only promotions that link to a store page. The price is kept for a live deal only (it
/// may include a coupon or PIX); an expired one is shown without a price, and the real one is read on accept.
fn candidate(deal: &Value, live: bool) -> Option<Candidate> {
    if deal["kind"] != "promotion" {
        return None;
    }
    let link = ProductLink::parse(deal["sourceUrl"].as_str()?)?;
    if SHORTENERS.contains(&link.host.as_str()) || is_host(&link.host, HOST) {
        return None;
    }
    Some(Candidate {
        url: link.url,
        host: link.host,
        store: String::new(),
        title: clean_title(deal["title"].as_str()?),
        price_minor: live
            .then(|| money(&deal["price"], "BRL"))
            .flatten()
            .map(|m| m.minor),
        seller: None,
    })
}

/// Drops the tags deals start with ("[Prime]", "[CC MERCADO PAGO]"): they describe the deal, not the product.
fn clean_title(title: &str) -> String {
    let mut rest = title.trim();
    while let Some(tag) = rest.strip_prefix('[') {
        match tag.split_once(']') {
            Some((_, after)) => rest = after.trim_start(),
            None => break,
        }
    }
    rest.to_owned()
}

/// Astro serialises props as `[0, value]` (a scalar or object) and `[1, [..]]` (a list); this gives plain JSON back.
fn untag(value: Value) -> Value {
    match value {
        Value::Array(pair) if pair.len() == 2 && (pair[0] == 0 || pair[0] == 1) => {
            let tag = pair[0].as_i64();
            let inner = pair.into_iter().nth(1).unwrap_or(Value::Null);
            match (tag, inner) {
                (Some(1), Value::Array(items)) => {
                    Value::Array(items.into_iter().map(untag).collect())
                }
                (_, Value::Object(map)) => {
                    Value::Object(map.into_iter().map(|(k, v)| (k, untag(v))).collect())
                }
                (_, other) => other,
            }
        }
        Value::Object(map) => Value::Object(map.into_iter().map(|(k, v)| (k, untag(v))).collect()),
        other => other,
    }
}
