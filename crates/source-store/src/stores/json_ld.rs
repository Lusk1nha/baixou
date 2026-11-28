//! The generic extractor: schema.org `Product` in JSON-LD (docs/SOURCES.md, "Reading the price"), and the
//! [`JsonLdStore`] adapter for every store it is enough for.

use kernel::Money;
use serde_json::Value;
use watch::{CheckOutcome, Listing, valid_gtin};

use super::{StoreAdapter, is_host};
use crate::{html, page::Page, price::money};

/// A store read by JSON-LD alone. `any()` is the catch-all for stores Baixou has no entry for.
pub struct JsonLdStore {
    name: Option<&'static str>,
    hosts: &'static [&'static str],
    manual_search: Option<(&'static str, &'static str)>,
    search_host: Option<&'static str>,
    search_template: Option<&'static str>,
}

impl JsonLdStore {
    /// A known store.
    #[must_use]
    pub const fn new(name: &'static str, hosts: &'static [&'static str]) -> Self {
        Self {
            name: Some(name),
            hosts,
            manual_search: None,
            search_host: None,
            search_template: None,
        }
    }

    /// Searched generically by Baixou itself, at this host (every store the person watches is, too).
    #[must_use]
    pub const fn searched_at(mut self, host: &'static str) -> Self {
        self.search_host = Some(host);
        self
    }

    /// Searched generically at this host with a known address (`{q}` for the text): for a store whose home page does
    /// not say where its search is, or to skip the home request.
    #[must_use]
    pub const fn searched_with(mut self, host: &'static str, template: &'static str) -> Self {
        self.search_host = Some(host);
        self.search_template = Some(template);
        self
    }

    /// Where the user can search this store by hand (host, URL template).
    #[must_use]
    pub const fn with_manual_search(mut self, host: &'static str, template: &'static str) -> Self {
        self.manual_search = Some((host, template));
        self
    }

    /// Any host.
    #[must_use]
    pub const fn any() -> Self {
        Self {
            name: None,
            hosts: &[],
            manual_search: None,
            search_host: None,
            search_template: None,
        }
    }
}

impl StoreAdapter for JsonLdStore {
    fn name(&self) -> Option<&str> {
        self.name
    }

    fn manual_search(&self) -> Option<(&str, &str)> {
        self.manual_search
    }

    fn search_host(&self) -> Option<&str> {
        self.search_host
    }

    fn search_template(&self) -> Option<&str> {
        self.search_template
    }

    /// Unless the person searches this store by hand (it blocks the app).
    fn generic_search(&self) -> bool {
        self.manual_search.is_none()
    }

    fn handles(&self, host: &str) -> bool {
        self.name.is_none() || self.hosts.iter().any(|d| is_host(host, d))
    }

    fn extract(&self, page: &Page<'_>) -> Option<CheckOutcome> {
        extract(page.body)
    }
}

/// `None` when the page has no JSON-LD `Product`; otherwise the outcome it describes.
pub fn extract(page: &str) -> Option<CheckOutcome> {
    let values: Vec<Value> = html::scripts(page, "application/ld+json")
        .into_iter()
        .filter_map(|script| serde_json::from_str(script).ok())
        .collect();
    // A category or search page lists many products; none of them is "the" product of the link.
    if values.iter().any(is_listing_page) {
        return None;
    }
    let mut products = Vec::new();
    for value in &values {
        collect_products(value, &mut products);
    }
    let main = *products
        .iter()
        .find(|p| p.get("offers").is_some())
        .or(products.first())?;
    // Some pages describe the same product twice (Samsung: an Offer and an AggregateOffer). Others list related
    // products; only blocks about the main one count.
    let same: Vec<&Value> = products
        .into_iter()
        .filter(|p| same_product(main, p))
        .collect();

    let mut prices: Vec<(Money, bool)> = Vec::new();
    for product in &same {
        if let Some(offers) = product.get("offers") {
            collect_prices(offers, &mut prices);
        }
    }
    let listing = listing(main, &same);
    let mut in_stock: Vec<Money> = prices
        .iter()
        .filter(|(_, ok)| *ok)
        .map(|(m, _)| m.clone())
        .collect();
    in_stock.sort_by_key(|m| m.minor);
    Some(match (in_stock.first(), in_stock.last()) {
        (Some(low), Some(high)) => CheckOutcome::Read {
            price: low.clone(),
            list_price: (high.minor > low.minor).then(|| high.clone()),
            listing,
        },
        _ if !prices.is_empty() => CheckOutcome::OutOfStock(listing),
        _ => CheckOutcome::PriceNotFound(listing),
    })
}

fn is_listing_page(value: &Value) -> bool {
    match value {
        Value::Array(items) => items.iter().any(is_listing_page),
        Value::Object(map) => {
            ["CollectionPage", "SearchResultsPage"]
                .iter()
                .any(|t| is_type(value, t))
                || map.get("@graph").is_some_and(is_listing_page)
        }
        _ => false,
    }
}

fn collect_products<'a>(value: &'a Value, out: &mut Vec<&'a Value>) {
    match value {
        Value::Array(items) => items.iter().for_each(|v| collect_products(v, out)),
        Value::Object(map) => {
            if is_type(value, "Product") {
                out.push(value);
            }
            if let Some(graph) = map.get("@graph") {
                collect_products(graph, out);
            }
        }
        _ => {}
    }
}

fn is_type(value: &Value, name: &str) -> bool {
    match value.get("@type") {
        Some(Value::String(t)) => t == name,
        Some(Value::Array(ts)) => ts.iter().any(|t| t.as_str() == Some(name)),
        _ => false,
    }
}

fn same_product(a: &Value, b: &Value) -> bool {
    let key = |v: &Value, k: &str| {
        v.get(k)
            .and_then(Value::as_str)
            .map(|s| s.trim().to_lowercase())
    };
    std::ptr::eq(a, b)
        || ["name", "sku", "gtin13", "gtin"]
            .iter()
            .any(|k| key(a, k).is_some() && key(a, k) == key(b, k))
}

/// Every `(price, in stock)` an `offers` value holds: Offer, AggregateOffer (low and high), nested offers.
fn collect_prices(offers: &Value, out: &mut Vec<(Money, bool)>) {
    match offers {
        Value::Array(items) => items.iter().for_each(|o| collect_prices(o, out)),
        Value::Object(_) => {
            let currency = offers
                .get("priceCurrency")
                .and_then(Value::as_str)
                .unwrap_or("BRL");
            let in_stock = offers
                .get("availability")
                .and_then(Value::as_str)
                .is_none_or(available);
            let spec = offers
                .get("priceSpecification")
                .and_then(|s| s.get("price"));
            for value in [
                offers.get("price"),
                offers.get("lowPrice"),
                offers.get("highPrice"),
                spec,
            ]
            .into_iter()
            .flatten()
            {
                if let Some(m) = money(value, currency) {
                    out.push((m, in_stock));
                }
            }
            if let Some(nested) = offers.get("offers") {
                collect_prices(nested, out);
            }
        }
        _ => {}
    }
}

fn available(availability: &str) -> bool {
    let a = availability.rsplit('/').next().unwrap_or(availability);
    !matches!(a, "OutOfStock" | "SoldOut" | "Discontinued")
}

fn text(value: Option<&Value>) -> Option<String> {
    match value? {
        Value::String(s) => Some(html::decode(s)).filter(|s| !s.is_empty()),
        Value::Object(o) => text(o.get("name").or_else(|| o.get("url"))),
        Value::Array(items) => text(items.first()),
        _ => None,
    }
}

fn listing(main: &Value, all: &[&Value]) -> Listing {
    let first = |keys: &[&str]| {
        all.iter()
            .find_map(|p| keys.iter().find_map(|k| text(p.get(*k))))
    };
    let gtin = all.iter().find_map(|p| {
        ["gtin13", "gtin", "gtin14", "gtin12", "gtin8", "ean"]
            .iter()
            .filter_map(|k| {
                p.get(*k).and_then(|v| {
                    v.as_str()
                        .map(str::to_owned)
                        .or_else(|| v.as_u64().map(|n| n.to_string()))
                })
            })
            .find_map(|code| valid_gtin(&code))
    });
    Listing {
        title: text(main.get("name")),
        image_url: first(&["image"]),
        gtin,
        brand: first(&["brand"]),
        mpn: first(&["mpn"]),
        seller: all.iter().find_map(|p| p.get("offers").and_then(seller)),
    }
}

fn seller(offers: &Value) -> Option<String> {
    match offers {
        Value::Array(items) => items.iter().find_map(seller),
        Value::Object(_) => {
            text(offers.get("seller")).or_else(|| offers.get("offers").and_then(seller))
        }
        _ => None,
    }
}
