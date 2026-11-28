//! Ports: what the use cases need from the outside. Adapters implement them; every one has a fake.

use kernel::BoxFuture;

use super::{
    flight::{FlightDayResult, FlightOutcome, FlightQuery, FlightWatch},
    host::HostProfile,
    item::{NewAlert, WatchItem},
    link::ProductLink,
    matching::{Candidate, Match, Opinion, SearchOutcome, SearchQuery, Seed},
    notice::AlertNotice,
    offer::Observation,
    outcome::{CheckOutcome, OutcomeKind},
    rules::AlertKind,
    rules::PriceWindow,
};
use crate::Result;

/// A store's own search page for a product, for the user to open when Baixou cannot search it itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ManualSearch {
    /// Store host without `www.` (as an offer's host).
    pub host: String,
    /// Display name ("Magazine Luiza").
    pub store: String,
    /// The search page for the product.
    pub url: String,
}

/// Reads one offer's page. Never errors for an expected situation: it returns a [`CheckOutcome`].
pub trait PriceSource: Send + Sync {
    /// Highest fetch-ladder rung this source can use (docs/SOURCES.md).
    fn max_rung(&self) -> u8;
    /// Display name of the store behind a link ("Kabum"), from the source's store registry.
    fn store_name(&self, link: &ProductLink) -> String;
    /// Fetches `url` with the fetcher of `rung`.
    fn fetch<'a>(&'a self, url: &'a str, rung: u8) -> BoxFuture<'a, CheckOutcome>;
    /// Hosts whose search this source can read (Phase 6 discovery).
    fn search_hosts(&self) -> Vec<String>;
    /// Whether Baixou can search `host` at all (an adapter search, or the generic one): nothing is requested.
    fn can_search(&self, host: &str) -> bool {
        self.search_hosts().iter().any(|h| h == host)
    }
    /// Search pages of the stores Baixou cannot search itself (they block it), for `text`; nothing is requested.
    fn manual_searches(&self, _text: &str) -> Vec<ManualSearch> {
        Vec::new()
    }
    /// Searches one store with the fetcher of `rung`.
    fn search<'a>(
        &'a self,
        host: &'a str,
        query: &'a SearchQuery,
        rung: u8,
    ) -> BoxFuture<'a, SearchOutcome>;
}

/// Searches flights (Phase 7): one route on one date. Never errors for an expected situation.
pub trait FlightSource: Send + Sync {
    /// Reads the results of one search.
    fn search_flight<'a>(&'a self, query: &'a FlightQuery) -> BoxFuture<'a, FlightOutcome>;
}

/// An optional second opinion on `Probable` candidates: an LLM the user turned on (D16, D22). Only product listings
/// are sent, nothing about the user.
pub trait MatchJudge: Send + Sync {
    /// `None` when the judge is off or did not answer; the candidate stays as the policy left it.
    fn opinion<'a>(
        &'a self,
        seed: Seed<'a>,
        candidate: &'a Candidate,
    ) -> BoxFuture<'a, Option<Opinion>>;
}

/// Tells whether the machine is online, so a store that does not answer is not blamed for the user's internet.
pub trait NetworkProbe: Send + Sync {
    /// One cheap reachability check.
    fn is_online(&self) -> BoxFuture<'_, bool>;
}

/// Something that happened, published after its transaction committed (Observer).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WatchEvent {
    /// An offer of the item was checked (screens refresh it).
    ItemChecked {
        /// Item.
        item_id: String,
    },
    /// Alerts were written to the outbox (the notifier wakes up).
    AlertsRaised {
        /// Item.
        item_id: String,
        /// How many.
        count: usize,
    },
}

/// Receives events: the shell forwards them to the UI and wakes the notifier.
pub trait EventSink: Send + Sync {
    /// Called after commit, never inside a transaction.
    fn publish(&self, event: WatchEvent);
}

/// A delivery channel for alerts (desktop, Telegram).
pub trait Notifier: Send + Sync {
    /// Stable channel name, the key in `alerts.delivered`.
    fn channel(&self) -> &'static str;
    /// Delivers one alert. An error leaves it in the outbox for the next round.
    fn send<'a>(
        &'a self,
        notice: &'a AlertNotice,
    ) -> BoxFuture<'a, std::result::Result<(), String>>;
}

/// An offer whose check is due.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DueOffer {
    /// Item.
    pub item_id: String,
    /// Offer.
    pub offer_id: String,
    /// Its link.
    pub link: ProductLink,
}

/// One check row, with the observation when the read was sane.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CheckRecord {
    /// Check id.
    pub id: String,
    /// Item.
    pub item_id: String,
    /// Offer.
    pub offer_id: String,
    /// Stored outcome.
    pub kind: OutcomeKind,
    /// Rung used.
    pub rung: u8,
    /// Fetch time.
    pub duration_ms: i64,
    /// Unix ms.
    pub checked_at: i64,
    /// Price and list price, appended to the history.
    pub observation: Option<Observation>,
    /// Typed by the user, not read from a store.
    pub manual: bool,
}

/// Opens a unit of work (one database transaction). Named `Storage`, not `Store`: "store" is a shop here.
pub trait Storage: Send + Sync {
    /// Begins a transaction. Never hold one across network I/O.
    ///
    /// # Errors
    /// `Storage` when the database fails.
    fn begin(&self) -> Result<Box<dyn UnitOfWork + '_>>;
}

/// A transaction exposing the item repository and what is written with it. Dropped without
/// [`UnitOfWork::commit`], it rolls back.
pub trait UnitOfWork {
    /// The item with its offers (last read and last outcome filled in) and rules.
    fn item(&mut self, id: &str) -> Result<Option<WatchItem>>;
    /// History the goals look at.
    fn price_window(&mut self, item_id: &str, now: i64) -> Result<PriceWindow>;
    /// Inserts or updates the item, its offers and its rules.
    fn save_item(&mut self, item: &WatchItem) -> Result<()>;
    /// Appends a check (and its observation).
    fn insert_check(&mut self, check: &CheckRecord) -> Result<()>;
    /// Appends an alert to the outbox.
    fn insert_alert(&mut self, item_id: &str, alert: &NewAlert, now: i64) -> Result<()>;
    /// The host's profile, if it was ever saved.
    fn host_profile(&mut self, host: &str) -> Result<Option<HostProfile>>;
    /// Saves a host's profile.
    fn save_host_profile(&mut self, profile: &HostProfile) -> Result<()>;
    /// Marks every alert as seen.
    fn mark_alerts_seen(&mut self, now: i64) -> Result<()>;
    /// Live offers of active items with `next_check_at <= now`, most overdue first.
    fn due_offers(&mut self, now: i64) -> Result<Vec<DueOffer>>;
    /// Alerts created since `since` that `channel` has not delivered, oldest first.
    fn pending_alerts(&mut self, channel: &str, since: i64) -> Result<Vec<AlertNotice>>;
    /// Records delivery of an alert on a channel.
    fn mark_delivered(&mut self, alert_id: &str, channel: &str, at: i64) -> Result<()>;
    /// Saves what a search found. A link already judged by the user keeps their verdict; a pending one is updated.
    fn save_candidates(
        &mut self,
        item_id: &str,
        found: &[(Candidate, Match)],
        now: i64,
    ) -> Result<()>;
    /// Opinions the judge already gave on the item's candidates, by URL, so a pair is never judged twice.
    fn candidate_opinions(&mut self, item_id: &str) -> Result<Vec<(String, Opinion)>>;
    /// URL of a pending candidate of the item.
    fn candidate_url(&mut self, item_id: &str, candidate_id: &str) -> Result<Option<String>>;
    /// Records the user's verdict (`accepted` or `rejected`) on a candidate.
    fn set_candidate_status(
        &mut self,
        item_id: &str,
        candidate_id: &str,
        status: &str,
    ) -> Result<()>;
    /// Marks an offer as found by discovery (`offers.origin = 'found'`; pasted links stay `pasted`).
    fn mark_offer_found(&mut self, offer_id: &str) -> Result<()>;
    /// Hosts of the stores the person watches (live offers of active items): the ones worth searching for other items.
    fn offer_hosts(&mut self) -> Result<Vec<String>>;
    /// Stamps the item's last search.
    fn mark_searched(&mut self, item_id: &str, now: i64) -> Result<()>;
    /// The active item searched longest ago (or never), if that was before `before`.
    fn due_search(&mut self, before: i64) -> Result<Option<String>>;
    /// A flight watch.
    fn flight(&mut self, id: &str) -> Result<Option<FlightWatch>>;
    /// Inserts or updates a flight watch.
    fn save_flight(&mut self, flight: &FlightWatch) -> Result<()>;
    /// Appends one check of a flight: a row per date searched.
    fn insert_flight_results(
        &mut self,
        flight_id: &str,
        checked_at: i64,
        days: &[FlightDayResult],
    ) -> Result<()>;
    /// The chosen price of each earlier check of a flight, oldest first (checks with no fare left out).
    fn flight_picks(&mut self, flight_id: &str) -> Result<Vec<i64>>;
    /// Google's verdict (`low | normal | high`) for the date chosen in the last check, if there was one.
    fn flight_last_verdict(&mut self, flight_id: &str) -> Result<Option<String>>;
    /// Appends a flight alert to the outbox (`flight_alerts`, delivered with the items' alerts).
    fn insert_flight_alert(
        &mut self,
        flight_id: &str,
        kind: AlertKind,
        price_minor: i64,
        previous_minor: i64,
        now: i64,
    ) -> Result<()>;
    /// The active flight most overdue, if any is due at `now`.
    fn due_flight(&mut self, now: i64) -> Result<Option<String>>;
    /// Sets the check interval of every live offer (Settings → interval).
    fn set_interval_all(&mut self, minutes: i64) -> Result<()>;
    /// Commits.
    fn commit(self: Box<Self>) -> Result<()>;
}
