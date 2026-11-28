//! Fakes and builders for tests and for running without a network. Behind the `testing` feature.

use std::{
    collections::HashMap,
    sync::{
        Mutex, PoisonError,
        atomic::{AtomicBool, Ordering},
    },
};

use kernel::{BoxFuture, Money};

use crate::{
    AlertNotice, Candidate, CheckOutcome, EventSink, FlightOutcome, FlightQuery, FlightSource,
    Listing, MatchJudge, NetworkProbe, Notifier, Opinion, PriceSource, ProductLink, SearchOutcome,
    SearchQuery, Seed, WatchEvent,
};

/// Scripted outcomes and whether the last one was already served.
type Queue = (Vec<CheckOutcome>, bool);

/// A source that answers from a script: per URL and rung, a queue of outcomes; the last one repeats until more
/// are scripted.
#[derive(Default)]
pub struct FakeSource {
    /// Queue, and whether its last outcome was already served (then the next `script` replaces it).
    script: Mutex<HashMap<(String, u8), Queue>>,
    calls: Mutex<Vec<(String, u8)>>,
    /// Search answers per `(host, query kind)`; a host listed here is searchable.
    searches: Mutex<HashMap<(String, &'static str), SearchOutcome>>,
    search_calls: Mutex<Vec<(String, String)>>,
}

impl FakeSource {
    /// Queues outcomes for `url` at `rung`.
    pub fn script(&self, url: &str, rung: u8, outcomes: impl IntoIterator<Item = CheckOutcome>) {
        let mut script = self
            .script
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let (queue, served) = script.entry((url.to_owned(), rung)).or_default();
        if *served {
            queue.clear();
            *served = false;
        }
        queue.extend(outcomes);
    }

    /// Answers a search of `host` by `kind` (`gtin`, `model`, `title`) with `outcome`.
    pub fn script_search(&self, host: &str, kind: &'static str, outcome: SearchOutcome) {
        self.searches
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .insert((host.to_owned(), kind), outcome);
    }

    /// Every `(host, query text)` searched, in order.
    pub fn search_calls(&self) -> Vec<(String, String)> {
        self.search_calls
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    /// Every `(url, rung)` fetched, in order.
    pub fn calls(&self) -> Vec<(String, u8)> {
        self.calls
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone()
    }
}

impl PriceSource for FakeSource {
    fn max_rung(&self) -> u8 {
        2
    }

    fn store_name(&self, link: &ProductLink) -> String {
        link.host.clone()
    }

    fn fetch<'a>(&'a self, url: &'a str, rung: u8) -> BoxFuture<'a, CheckOutcome> {
        self.calls
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .push((url.to_owned(), rung));
        let mut script = self
            .script
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let outcome = match script.get_mut(&(url.to_owned(), rung)) {
            Some((queue, _)) if queue.len() > 1 => queue.remove(0),
            Some((queue, served)) => {
                *served = true;
                queue.first().cloned().unwrap_or(CheckOutcome::Network)
            }
            None => CheckOutcome::Network,
        };
        Box::pin(async move { outcome })
    }

    fn search_hosts(&self) -> Vec<String> {
        let mut hosts: Vec<String> = self
            .searches
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .keys()
            .map(|(h, _)| h.clone())
            .collect();
        hosts.sort();
        hosts.dedup();
        hosts
    }

    fn search<'a>(
        &'a self,
        host: &'a str,
        query: &'a SearchQuery,
        _rung: u8,
    ) -> BoxFuture<'a, SearchOutcome> {
        let outcome = self
            .searches
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get(&(host.to_owned(), query.kind()))
            .cloned()
            .unwrap_or(SearchOutcome::Unsupported);
        if outcome != SearchOutcome::Unsupported {
            self.search_calls
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .push((host.to_owned(), query.text().to_owned()));
        }
        Box::pin(async move { outcome })
    }
}

/// A sane read in BRL.
#[must_use]
pub fn read(minor: i64) -> CheckOutcome {
    CheckOutcome::Read {
        price: Money::new(minor, "BRL"),
        list_price: None,
        listing: Listing {
            title: Some("Produto".into()),
            ..Listing::default()
        },
    }
}

/// A probe the test switches on and off. Online by default.
pub struct FakeProbe(AtomicBool);

impl Default for FakeProbe {
    fn default() -> Self {
        Self(AtomicBool::new(true))
    }
}

impl FakeProbe {
    /// Sets the answer.
    pub fn set_online(&self, online: bool) {
        self.0.store(online, Ordering::SeqCst);
    }
}

impl NetworkProbe for FakeProbe {
    fn is_online(&self) -> BoxFuture<'_, bool> {
        let online = self.0.load(Ordering::SeqCst);
        Box::pin(async move { online })
    }
}

/// Records every event published.
#[derive(Default)]
pub struct RecordingEvents(Mutex<Vec<WatchEvent>>);

impl RecordingEvents {
    /// Events so far.
    pub fn events(&self) -> Vec<WatchEvent> {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

impl EventSink for RecordingEvents {
    fn publish(&self, event: WatchEvent) {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(event);
    }
}

/// A channel that records what it was asked to send, or fails on demand.
#[derive(Default)]
pub struct FakeNotifier {
    sent: Mutex<Vec<AlertNotice>>,
    failing: AtomicBool,
}

impl FakeNotifier {
    /// Notices delivered so far.
    pub fn sent(&self) -> Vec<AlertNotice> {
        self.sent
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    /// Makes every send fail (or succeed again).
    pub fn set_failing(&self, failing: bool) {
        self.failing.store(failing, Ordering::SeqCst);
    }
}

impl Notifier for FakeNotifier {
    fn channel(&self) -> &'static str {
        "fake"
    }

    fn send<'a>(&'a self, notice: &'a AlertNotice) -> BoxFuture<'a, Result<(), String>> {
        let result = if self.failing.load(Ordering::SeqCst) {
            Err("fake failure".to_owned())
        } else {
            self.sent
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .push(notice.clone());
            Ok(())
        };
        Box::pin(async move { result })
    }
}

/// A judge that gives the same opinion to every candidate (`None`: the judge is off), and records the titles asked.
#[derive(Default)]
pub struct FakeJudge {
    answer: Mutex<Option<Opinion>>,
    asked: Mutex<Vec<String>>,
}

impl FakeJudge {
    /// Sets the opinion it gives from now on.
    pub fn answer(&self, opinion: Option<Opinion>) {
        *self.answer.lock().unwrap_or_else(PoisonError::into_inner) = opinion;
    }

    /// Candidate titles it was asked about, in order.
    pub fn asked(&self) -> Vec<String> {
        self.asked
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

impl MatchJudge for FakeJudge {
    fn opinion<'a>(
        &'a self,
        _seed: Seed<'a>,
        candidate: &'a Candidate,
    ) -> BoxFuture<'a, Option<Opinion>> {
        self.asked
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(candidate.title.clone());
        let answer = self
            .answer
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone();
        Box::pin(async move { answer })
    }
}

/// Flight searches answered per departure date (`Network` for a date not scripted), recording each search.
#[derive(Default)]
pub struct FakeFlights {
    answers: Mutex<HashMap<String, FlightOutcome>>,
    searched: Mutex<Vec<FlightQuery>>,
}

impl FakeFlights {
    /// Answers searches leaving on `date`.
    pub fn script(&self, date: &str, outcome: FlightOutcome) {
        self.answers
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .insert(date.to_owned(), outcome);
    }

    /// Every search, in order.
    pub fn searched(&self) -> Vec<FlightQuery> {
        self.searched
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

impl FlightSource for FakeFlights {
    fn search_flight<'a>(&'a self, query: &'a FlightQuery) -> BoxFuture<'a, FlightOutcome> {
        self.searched
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(query.clone());
        let outcome = self
            .answers
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get(&query.depart_date)
            .cloned()
            .unwrap_or(FlightOutcome::Network);
        Box::pin(async move { outcome })
    }
}
