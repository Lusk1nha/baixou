//! `Polite`: the rate-limit decorator around any [`PriceSource`]. One request at a time per host, with a minimum
//! gap plus jitter between them (docs/ARCHITECTURE.md, "Polite by default"). A product rule, not an optimisation.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime},
};

use kernel::BoxFuture;

use crate::{
    CheckOutcome, FlightOutcome, FlightQuery, FlightSource, PriceSource, ProductLink,
    SearchOutcome, SearchQuery,
};

/// Minimum gap between two requests to one host.
pub const HOST_GAP: Duration = Duration::from_secs(8);
/// Up to this much random extra wait on top of the gap.
pub const HOST_JITTER: Duration = Duration::from_secs(4);

type Slot = Arc<tokio::sync::Mutex<Option<Instant>>>;

/// Wraps a source with the per-host gap and jitter.
pub struct Polite<S> {
    inner: S,
    gap: Duration,
    jitter: Duration,
    hosts: Mutex<HashMap<String, Slot>>,
}

impl<S> Polite<S> {
    /// The default gap and jitter.
    pub fn new(inner: S) -> Self {
        Self::with_gap(inner, HOST_GAP, HOST_JITTER)
    }

    /// Custom timing (tests).
    pub fn with_gap(inner: S, gap: Duration, jitter: Duration) -> Self {
        Self {
            inner,
            gap,
            jitter,
            hosts: Mutex::new(HashMap::new()),
        }
    }

    fn slot(&self, host: &str) -> Slot {
        let mut hosts = self
            .hosts
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        hosts.entry(host.to_owned()).or_default().clone()
    }

    fn wait_after_last(&self) -> Duration {
        let nanos = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .map_or(0, |d| d.subsec_nanos());
        let jitter_ms = u64::try_from(self.jitter.as_millis()).unwrap_or(0);
        self.gap
            + Duration::from_millis(if jitter_ms == 0 {
                0
            } else {
                u64::from(nanos) % jitter_ms
            })
    }
}

impl<S: PriceSource> PriceSource for Polite<S> {
    fn max_rung(&self) -> u8 {
        self.inner.max_rung()
    }

    fn store_name(&self, link: &ProductLink) -> String {
        self.inner.store_name(link)
    }

    fn fetch<'a>(&'a self, url: &'a str, rung: u8) -> BoxFuture<'a, CheckOutcome> {
        let host = ProductLink::parse(url).map(|l| l.host).unwrap_or_default();
        Box::pin(self.paced(host, self.inner.fetch(url, rung)))
    }

    fn search_hosts(&self) -> Vec<String> {
        self.inner.search_hosts()
    }

    fn can_search(&self, host: &str) -> bool {
        self.inner.can_search(host)
    }

    fn manual_searches(&self, text: &str) -> Vec<crate::ManualSearch> {
        self.inner.manual_searches(text)
    }

    /// Searching is never more aggressive than checking: same host slot, same gap.
    fn search<'a>(
        &'a self,
        host: &'a str,
        query: &'a SearchQuery,
        rung: u8,
    ) -> BoxFuture<'a, SearchOutcome> {
        Box::pin(self.paced(host.to_owned(), self.inner.search(host, query, rung)))
    }
}

/// Flight searches share one slot: they all go to Google Flights.
impl<S: FlightSource> FlightSource for Polite<S> {
    fn search_flight<'a>(&'a self, query: &'a FlightQuery) -> BoxFuture<'a, FlightOutcome> {
        Box::pin(self.paced("flights".to_owned(), self.inner.search_flight(query)))
    }
}

impl<S> Polite<S> {
    /// Runs `request` once the host's previous request is at least the gap (plus jitter) behind.
    async fn paced<T>(&self, host: String, request: BoxFuture<'_, T>) -> T {
        let slot = self.slot(&host);
        let mut last = slot.lock().await;
        if let Some(at) = *last {
            let wait = self.wait_after_last().saturating_sub(at.elapsed());
            tokio::time::sleep(wait).await;
        }
        let out = request.await;
        *last = Some(Instant::now());
        out
    }
}
