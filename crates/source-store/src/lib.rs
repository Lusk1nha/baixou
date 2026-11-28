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
use watch::{CheckOutcome, PriceSource, ProductLink};

pub use fetchers::{ChromeFetcher, Fetcher, PlainFetcher, Response};
pub use page::{Page, read_page};
pub use probe::TcpProbe;
pub use stores::{Amazon, JsonLdStore, MercadoLivre, StoreAdapter, StoreRegistry};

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

    async fn get(&self, url: &str, rung: u8) -> CheckOutcome {
        let index = usize::from(rung.max(1) - 1).min(self.ladder.len().saturating_sub(1));
        let Some(fetcher) = self.ladder.get(index) else {
            return CheckOutcome::Network;
        };
        let host = ProductLink::parse(url).map(|l| l.host).unwrap_or_default();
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
}
