//! Stores: one Strategy per store, picked by host through the [`StoreRegistry`]. A store that needs its own
//! extraction (Amazon's buy box) or its own block signature (Mercado Livre's login wall) is one adapter; every other
//! store is a [`JsonLdStore`] entry with its display name. Adding a store never touches the pipeline.

mod amazon;
pub(crate) mod json_ld;
mod kabum;
mod mercado_livre;
mod pelando;
mod vtex;

use watch::{CheckOutcome, SearchOutcome, SearchQuery};

pub use amazon::Amazon;
pub use json_ld::JsonLdStore;
pub use kabum::Kabum;
pub use mercado_livre::MercadoLivre;
pub use pelando::Pelando;
pub use vtex::Vtex;

use crate::page::Page;

/// How one store is read.
pub trait StoreAdapter: Send + Sync {
    /// Display name ("Kabum"); `None` for the catch-all, which shows the host.
    fn name(&self) -> Option<&str>;
    /// Whether this adapter handles `host` (without `www.`).
    fn handles(&self, host: &str) -> bool;
    /// The outcome this store's page describes; `None` when it finds no product (the pipeline then tries JSON-LD).
    fn extract(&self, page: &Page<'_>) -> Option<CheckOutcome>;
    /// A store Baixou knows it cannot read (Mercado Livre's login wall, S1/S4): nothing is requested and the link is
    /// reported as `Blocked { signal: "unsupported_store" }` right away.
    fn unsupported(&self) -> bool {
        false
    }
    /// The store's own search page for `text`, for the user to open when Baixou cannot search it (Phase 6): the
    /// store's host and the URL template with `{q}` (`%20`), `{plus}` (`+`) or `{slug}` (`-`).
    fn manual_search(&self) -> Option<(&str, &str)> {
        None
    }
    /// Whether a store with no search of its own is searched generically (its home page says how, docs/spikes.md S7).
    fn generic_search(&self) -> bool {
        false
    }
    /// The host Baixou searches this store at, when it can read its search (Phase 6; docs/spikes.md, S6).
    /// The store's search address with `{q}` for the text, when it is known and the home page does not say (a search
    /// built by script). Saves the home request of the generic search.
    fn search_template(&self) -> Option<&str> {
        None
    }

    fn search_host(&self) -> Option<&str> {
        None
    }
    /// The search URL for a query; `None` when the store cannot search that kind (no request is made).
    fn search_url(&self, _query: &SearchQuery) -> Option<String> {
        None
    }
    /// The results on a search page (`Found`, with an empty store name the pipeline fills), or `Blocked` for
    /// this store's own block signature; `None` when the page is not a results page.
    fn search_results(&self, _page: &Page<'_>) -> Option<SearchOutcome> {
        None
    }
}

/// Percent-encodes a search text for a query string (`+` for spaces).
pub(crate) fn encode_query(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for b in text.bytes() {
        match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'.' | b'_' => out.push(char::from(b)),
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

/// The ordered list of stores. The first adapter that handles a host wins; the last one handles every host.
pub struct StoreRegistry {
    stores: Vec<Box<dyn StoreAdapter>>,
}

impl StoreRegistry {
    /// A registry from adapters, in priority order. A catch-all [`JsonLdStore::any`] is appended.
    #[must_use]
    pub fn new(mut stores: Vec<Box<dyn StoreAdapter>>) -> Self {
        stores.push(Box::new(JsonLdStore::any()));
        Self { stores }
    }

    /// The adapter for a host.
    #[must_use]
    pub fn for_host(&self, host: &str) -> &dyn StoreAdapter {
        self.stores
            .iter()
            .find(|s| s.handles(host))
            .map_or_else(|| self.catch_all(), AsRef::as_ref)
    }

    /// Display name for a host: the store's, or the host itself.
    #[must_use]
    pub fn name(&self, host: &str) -> String {
        self.for_host(host)
            .name()
            .map_or_else(|| host.to_owned(), str::to_owned)
    }

    /// Hosts whose search Baixou can read.
    #[must_use]
    pub fn search_hosts(&self) -> Vec<String> {
        self.stores
            .iter()
            .filter_map(|s| s.search_host().map(str::to_owned))
            .collect()
    }

    /// Whether `host` is searched generically: no adapter search of its own, not unsupported, and not one the person
    /// searches by hand.
    #[must_use]
    pub fn generic_search(&self, host: &str) -> bool {
        let store = self.for_host(host);
        !store.unsupported() && store.generic_search()
    }

    /// Search pages of the stores that cannot be searched, filled with `text`.
    #[must_use]
    pub fn manual_searches(&self, text: &str) -> Vec<watch::ManualSearch> {
        self.stores
            .iter()
            .filter_map(|s| {
                let (host, template) = s.manual_search()?;
                Some(watch::ManualSearch {
                    host: host.to_owned(),
                    store: s.name().unwrap_or(host).to_owned(),
                    url: fill(template, text),
                })
            })
            .collect()
    }

    fn catch_all(&self) -> &dyn StoreAdapter {
        self.stores.last().map_or(&CATCH_ALL, AsRef::as_ref)
    }
}

static CATCH_ALL: JsonLdStore = JsonLdStore::any();

impl Default for StoreRegistry {
    /// The stores the users use (docs/spikes.md). Order matters only where hosts overlap.
    fn default() -> Self {
        Self::new(vec![
            Box::new(Amazon),
            Box::new(MercadoLivre),
            Box::new(Kabum),
            Box::new(Pelando),
            Box::new(Vtex::new("Samsung", "shop.samsung.com", "/br")),
            Box::new(
                JsonLdStore::new("Magazine Luiza", &["magazineluiza.com.br"]).with_manual_search(
                    "magazineluiza.com.br",
                    "https://www.magazineluiza.com.br/busca/{q}/",
                ),
            ),
            Box::new(
                JsonLdStore::new("Casas Bahia", &["casasbahia.com.br"])
                    .with_manual_search("casasbahia.com.br", "https://www.casasbahia.com.br/{q}/b"),
            ),
            Box::new(
                JsonLdStore::new("Pichau", &["pichau.com.br"])
                    .searched_with("pichau.com.br", "https://www.pichau.com.br/search?q={q}"),
            ),
            Box::new(
                JsonLdStore::new("Terabyte", &["terabyteshop.com.br"])
                    .searched_at("terabyteshop.com.br"),
            ),
            Box::new(
                JsonLdStore::new("Carrefour", &["carrefour.com.br"])
                    .searched_at("carrefour.com.br"),
            ),
        ])
    }
}

/// A search URL template with the text in it: `{q}` as `%20`, `{plus}` as `+`, `{slug}` joined by `-`.
fn fill(template: &str, text: &str) -> String {
    let words: Vec<&str> = text.split_whitespace().collect();
    template
        .replace("{q}", &encode_query(text).replace('+', "%20"))
        .replace("{plus}", &encode_query(text))
        .replace("{slug}", &encode_query(&words.join("-")))
}

/// `host` is `domain` or one of its subdomains.
pub(crate) fn is_host(host: &str, domain: &str) -> bool {
    host == domain
        || host
            .strip_suffix(domain)
            .is_some_and(|sub| sub.ends_with('.'))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_store_with_a_known_search_address_skips_the_home_page() {
        let registry = StoreRegistry::default();
        assert_eq!(
            registry.for_host("pichau.com.br").search_template(),
            Some("https://www.pichau.com.br/search?q={q}")
        );
        assert_eq!(
            registry.for_host("terabyteshop.com.br").search_template(),
            None
        );
    }

    #[test]
    fn hosts_resolve_to_their_store_and_unknown_ones_to_the_catch_all() {
        let registry = StoreRegistry::default();
        assert_eq!(registry.name("kabum.com.br"), "Kabum");
        assert_eq!(registry.name("amazon.com.br"), "Amazon");
        assert_eq!(
            registry.name("produto.mercadolivre.com.br"),
            "Mercado Livre"
        );
        assert_eq!(registry.name("loja.exemplo.com.br"), "loja.exemplo.com.br");
        assert!(!is_host("notkabum.com.br", "kabum.com.br"));
    }
}
