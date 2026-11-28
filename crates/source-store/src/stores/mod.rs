//! Stores: one Strategy per store, picked by host through the [`StoreRegistry`]. A store that needs its own
//! extraction (Amazon's buy box) or its own block signature (Mercado Livre's login wall) is one adapter; every other
//! store is a [`JsonLdStore`] entry with its display name. Adding a store never touches the pipeline.

mod amazon;
pub(crate) mod json_ld;
mod kabum;
mod mercado_livre;
mod vtex;

use watch::{CheckOutcome, SearchOutcome, SearchQuery};

pub use amazon::Amazon;
pub use json_ld::JsonLdStore;
pub use kabum::Kabum;
pub use mercado_livre::MercadoLivre;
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
    /// The host Baixou searches this store at, when it can read its search (Phase 6; docs/spikes.md, S6).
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
            Box::new(Vtex::new("Samsung", "shop.samsung.com", "/br")),
            Box::new(JsonLdStore::new(
                "Magazine Luiza",
                &["magazineluiza.com.br"],
            )),
            Box::new(JsonLdStore::new("Casas Bahia", &["casasbahia.com.br"])),
            Box::new(JsonLdStore::new("Pichau", &["pichau.com.br"])),
            Box::new(JsonLdStore::new("Terabyte", &["terabyteshop.com.br"])),
        ])
    }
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
