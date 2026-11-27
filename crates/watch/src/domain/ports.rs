//! Ports: what the use cases need from the outside. Adapters implement them; every one has a fake.

use kernel::BoxFuture;

use super::{
    host::HostProfile,
    item::{NewAlert, WatchItem},
    link::ProductLink,
    offer::Observation,
    outcome::{CheckOutcome, OutcomeKind},
    rules::PriceWindow,
};
use crate::Result;

/// Reads one offer's page. Never errors for an expected situation: it returns a [`CheckOutcome`].
pub trait PriceSource: Send + Sync {
    /// Highest fetch-ladder rung this source can use (docs/SOURCES.md).
    fn max_rung(&self) -> u8;
    /// Display name of the store behind a link ("Kabum"), from the source's store registry.
    fn store_name(&self, link: &ProductLink) -> String;
    /// Fetches `url` with the fetcher of `rung`.
    fn fetch<'a>(&'a self, url: &'a str, rung: u8) -> BoxFuture<'a, CheckOutcome>;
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
#[allow(clippy::missing_errors_doc)]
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
    /// Commits.
    fn commit(self: Box<Self>) -> Result<()>;
}
