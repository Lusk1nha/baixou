//! `PriceSource` for store pages (docs/SOURCES.md). Store payloads never leave this crate: everything becomes a
//! [`CheckOutcome`] (anti-corruption layer).
//!
//! - `fetchers/`: one `Fetcher` strategy per rung of the ladder (plain, Chrome emulation).
//! - `stores/`: one `StoreAdapter` strategy per store, picked by host through the `StoreRegistry`.
//! - `page`: the pipeline from a fetched page to an outcome.
//! - `probe`: the connectivity probe (`NetworkProbe`).

mod fetchers;
mod generic;
mod html;
mod page;
mod price;
mod probe;
mod stores;

use std::{collections::HashMap, sync::Mutex, time::Duration};

use kernel::BoxFuture;
use watch::{
    Candidate, CheckOutcome, HOST_GAP, PriceSource, ProductLink, SearchOutcome, SearchQuery,
};

pub use fetchers::{ChromeFetcher, Fetcher, PlainFetcher, Response};
pub use page::{Page, read_page, read_search};
pub use probe::TcpProbe;
pub use stores::{
    Amazon, JsonLdStore, Kabum, MercadoLivre, Pelando, StoreAdapter, StoreRegistry, Vtex,
};
pub use watch::UNSUPPORTED_STORE;

/// Reads store pages: the ladder of fetchers plus the store registry.
pub struct StoreSource {
    ladder: Vec<Box<dyn Fetcher>>,
    registry: StoreRegistry,
    /// Pause between the requests of one generic search (one search is several pages of the same store).
    gap: Duration,
    /// Per host: where its search is (origin, template with `{q}`), or `None` when its home page does not say.
    // ponytail: in memory, so a restart asks each home page again; persist it like `host_profile` if that shows.
    recipes: Mutex<HashMap<String, Option<(String, String)>>>,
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
        Self {
            ladder,
            registry,
            gap: HOST_GAP,
            recipes: Mutex::new(HashMap::new()),
        }
    }

    /// The pause between a generic search's requests (tests use none).
    #[must_use]
    pub fn with_gap(mut self, gap: Duration) -> Self {
        self.gap = gap;
        self
    }

    fn fetcher(&self, rung: u8) -> Option<&dyn Fetcher> {
        let index = usize::from(rung.max(1) - 1).min(self.ladder.len().saturating_sub(1));
        self.ladder.get(index).map(AsRef::as_ref)
    }

    async fn find(&self, host: &str, query: &SearchQuery, rung: u8) -> SearchOutcome {
        let Some(url) = self.registry.for_host(host).search_url(query) else {
            return if self.registry.generic_search(host) {
                self.find_generic(host, query, rung).await
            } else {
                SearchOutcome::Unsupported
            };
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

    /// A store with no adapter search: the home page says where its search is, the results give product links, and
    /// the best few are read like pasted links. For a barcode or model code, only pages that show it count.
    async fn find_generic(&self, host: &str, query: &SearchQuery, rung: u8) -> SearchOutcome {
        let Some(fetcher) = self.fetcher(rung) else {
            return SearchOutcome::Network;
        };
        let cached = self
            .recipes
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .get(host)
            .cloned();
        let known = self
            .registry
            .for_host(host)
            .search_template()
            .and_then(|t| {
                let (scheme, rest) = t.split_once("://")?;
                let origin = format!("{scheme}://{}", rest.split('/').next()?);
                Some((origin, t.to_owned()))
            });
        let recipe = if known.is_some() {
            known
        } else if let Some(recipe) = cached {
            recipe
        } else {
            let Some(home) = fetcher.get(&format!("https://{host}/")).await else {
                return SearchOutcome::Network;
            };
            if home.status >= 500 {
                return SearchOutcome::Network;
            }
            if home.status == 403 || home.status == 429 || page::challenge(&home.body).is_some() {
                return SearchOutcome::Blocked {
                    signal: "challenge".into(),
                };
            }
            let origin = home
                .final_url
                .split_once("://")
                .map(|(scheme, rest)| {
                    format!("{scheme}://{}", rest.split('/').next().unwrap_or(""))
                })
                .unwrap_or_default();
            let recipe = generic::template(&home.body, &origin).map(|t| (origin, t));
            self.recipes
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner)
                .insert(host.to_owned(), recipe.clone());
            tokio::time::sleep(self.gap).await;
            recipe
        };
        let Some((origin, template)) = recipe else {
            return SearchOutcome::Unsupported;
        };
        let (text, words) = match query {
            SearchQuery::Gtin(t) => (t.as_str(), Vec::new()),
            SearchQuery::Model(t) => (
                t.as_str(),
                vec![
                    t.to_lowercase()
                        .chars()
                        .filter(|c| c.is_alphanumeric())
                        .collect(),
                ],
            ),
            SearchQuery::Title(t) => (t.as_str(), generic::tokens(t)),
        };
        let url = template.replace("{q}", &stores::encode_query(text).replace('+', "%20"));
        let Some(response) = fetcher.get(&url).await else {
            return SearchOutcome::Network;
        };
        tracing::debug!(fetcher = fetcher.name(), %host, status = response.status, "searched (generic)");
        if response.status == 403
            || response.status == 429
            || page::challenge(&response.body).is_some()
        {
            return SearchOutcome::Blocked {
                signal: "challenge".into(),
            };
        }
        if response.status >= 500 {
            return SearchOutcome::Network;
        }
        let mut found = Vec::new();
        for link in generic::product_links(&response.body, &origin, &words) {
            tokio::time::sleep(self.gap).await;
            let CheckOutcome::Read { price, listing, .. } = self.get(&link, rung).await else {
                continue;
            };
            let shows = |ours: Option<&String>, theirs: Option<&String>| {
                ours.is_none_or(|a| theirs.is_none_or(|b| a == b))
            };
            let keep = match query {
                SearchQuery::Gtin(ean) => listing.gtin.as_ref() == Some(&format!("{ean:0>14}")),
                SearchQuery::Model(m) => {
                    let compact = |s: &String| -> String {
                        s.to_lowercase()
                            .chars()
                            .filter(|c| c.is_alphanumeric())
                            .collect()
                    };
                    shows(
                        Some(&compact(m)),
                        listing.mpn.as_ref().map(compact).as_ref(),
                    )
                }
                SearchQuery::Title(_) => true,
            };
            if !keep {
                continue;
            }
            let link_host = ProductLink::parse(&link)
                .map(|l| l.host)
                .unwrap_or_default();
            found.push(Candidate {
                url: link,
                store: self.registry.name(&link_host),
                host: link_host,
                title: listing.title.unwrap_or_default(),
                price_minor: Some(price.minor),
                seller: listing.seller,
            });
        }
        SearchOutcome::Found(found)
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

    fn can_search(&self, host: &str) -> bool {
        self.registry.search_hosts().iter().any(|h| h == host) || self.registry.generic_search(host)
    }

    fn manual_searches(&self, text: &str) -> Vec<watch::ManualSearch> {
        self.registry.manual_searches(text)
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
