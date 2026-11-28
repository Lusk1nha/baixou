//! `PriceSource` for store pages (docs/SOURCES.md). Store payloads never leave this crate: everything becomes a
//! [`CheckOutcome`] (anti-corruption layer).
//!
//! - `fetchers/`: one `Fetcher` strategy per rung of the ladder (plain, Chrome emulation).
//! - `stores/`: one `StoreAdapter` strategy per store, picked by host through the `StoreRegistry`.
//! - `page`: the pipeline from a fetched page to an outcome.
//! - `probe`: the connectivity probe (`NetworkProbe`).

mod fetchers;
mod html;
mod page;
mod price;
mod probe;
mod stores;

use kernel::BoxFuture;
use watch::{CheckOutcome, PriceSource, ProductLink, SearchOutcome, SearchQuery};

pub use fetchers::{ChromeFetcher, Fetcher, PlainFetcher, Response};
pub use page::{Page, read_page, read_search};
pub use probe::TcpProbe;
pub use stores::{Amazon, JsonLdStore, Kabum, MercadoLivre, StoreAdapter, StoreRegistry, Vtex};
pub use watch::UNSUPPORTED_STORE;

/// Reads store pages: the ladder of fetchers plus the store registry.
pub struct StoreSource {
    ladder: Vec<Box<dyn Fetcher>>,
    registry: StoreRegistry,
}

impl StoreSource {
    /// Factory: the production ladder (rung 1 plain, rung 2 Chrome) and the default stores.
    ///
    /// # Errors
    /// When the TLS backend cannot start.
    pub fn new() -> Result<Self, wreq::Error> {
        Ok(Self::with(
            vec![
                Box::new(PlainFetcher::new()?),
                Box::new(ChromeFetcher::new()?),
            ],
            StoreRegistry::default(),
        ))
    }

    /// Any ladder and registry (tests, or a new rung).
    #[must_use]
    pub fn with(ladder: Vec<Box<dyn Fetcher>>, registry: StoreRegistry) -> Self {
        Self { ladder, registry }
    }

    fn fetcher(&self, rung: u8) -> Option<&dyn Fetcher> {
        let index = usize::from(rung.max(1) - 1).min(self.ladder.len().saturating_sub(1));
        self.ladder.get(index).map(AsRef::as_ref)
    }

    async fn find(&self, host: &str, query: &SearchQuery, rung: u8) -> SearchOutcome {
        let Some(url) = self.registry.for_host(host).search_url(query) else {
            return SearchOutcome::Unsupported;
        };
        let Some(fetcher) = self.fetcher(rung) else {
            return SearchOutcome::Network;
        };
        let Some(response) = fetcher.get(&url).await else {
            return SearchOutcome::Network;
        };
        // Host and status only: the query (a product name or EAN) stays out of the logs like any query string.
        tracing::debug!(fetcher = fetcher.name(), %host, status = response.status, "searched");
        read_search(
            &self.registry,
            &Page {
                status: response.status,
                requested: &url,
                final_url: &response.final_url,
                body: &response.body,
            },
        )
    }

    async fn get(&self, url: &str, rung: u8) -> CheckOutcome {
        let host = ProductLink::parse(url).map(|l| l.host).unwrap_or_default();
        if self.registry.for_host(&host).unsupported() {
            return CheckOutcome::Blocked {
                signal: UNSUPPORTED_STORE.into(),
            };
        }
        let Some(fetcher) = self.fetcher(rung) else {
            return CheckOutcome::Network;
        };
        let Some(response) = fetcher.get(url).await else {
            tracing::debug!(fetcher = fetcher.name(), %host, "transport error");
            return CheckOutcome::Network;
        };
        // Host and status only: never the query string or the page content.
        tracing::debug!(
            fetcher = fetcher.name(),
            %host,
            status = response.status,
            bytes = response.body.len(),
            "fetched"
        );
        read_page(
            &self.registry,
            &Page {
                status: response.status,
                requested: url,
                final_url: &response.final_url,
                body: &response.body,
            },
        )
    }
}

impl PriceSource for StoreSource {
    fn max_rung(&self) -> u8 {
        u8::try_from(self.ladder.len()).unwrap_or(u8::MAX)
    }

    fn store_name(&self, link: &ProductLink) -> String {
        self.registry.name(&link.host)
    }

    fn fetch<'a>(&'a self, url: &'a str, rung: u8) -> BoxFuture<'a, CheckOutcome> {
        Box::pin(self.get(url, rung))
    }

    fn search_hosts(&self) -> Vec<String> {
        self.registry.search_hosts()
    }

    fn search<'a>(
        &'a self,
        host: &'a str,
        query: &'a SearchQuery,
        rung: u8,
    ) -> BoxFuture<'a, SearchOutcome> {
        Box::pin(self.find(host, query, rung))
    }
}
