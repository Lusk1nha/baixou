//! `Offer`: one place the price is read (a store link), the unit that gets checked (D15). Entity inside
//! [`super::item::WatchItem`]; only the aggregate changes it.

use kernel::{DAY_MS, MINUTE_MS, Money, new_id};

use super::{
    health::is_fresh,
    link::ProductLink,
    outcome::{CheckOutcome, OutcomeKind},
};

/// Consecutive failures that turn an offer `Broken`.
pub const BROKEN_AFTER: u32 = 3;
/// A read further than this from the offer's last good price is `Suspicious` (percent).
pub const SANITY_JUMP_PERCENT: i64 = 40;
/// Re-check delay after a suspicious read.
pub const SUSPICIOUS_RECHECK_MS: i64 = 15 * MINUTE_MS;

/// Offer lifecycle.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OfferStatus {
    /// Checked.
    Active,
    /// Failed [`BROKEN_AFTER`] times in a row; still checked, back to `Active` on the next good read.
    Broken,
    /// Removed by the user, kept with its history.
    Dropped,
}

impl OfferStatus {
    /// Stable string.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Broken => "broken",
            Self::Dropped => "dropped",
        }
    }

    /// Inverse of [`Self::as_str`].
    #[must_use]
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Active, Self::Broken, Self::Dropped]
            .into_iter()
            .find(|s| s.as_str() == text)
    }
}

/// A price and when it was read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PriceAt {
    /// The price.
    pub price: Money,
    /// Unix ms.
    pub at: i64,
}

/// A sane read to append to the history: price and card/list price.
pub type Observation = (Money, Option<Money>);

/// One store link of an item.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Offer {
    /// Offer id.
    pub id: String,
    /// Canonical URL.
    pub url: String,
    /// Host without `www.`.
    pub host: String,
    /// Store display name ("Kabum"), from the store registry.
    pub store: String,
    /// The store's title.
    pub title: Option<String>,
    /// Marketplace seller.
    pub seller: Option<String>,
    /// Lifecycle.
    pub status: OfferStatus,
    /// Check interval.
    pub interval_minutes: i64,
    /// Next scheduled check, unix ms.
    pub next_check_at: i64,
    /// Failures in a row.
    pub consecutive_failures: u32,
    /// A suspicious price waiting for a second matching read.
    pub suspect_minor: Option<i64>,
    /// Last good read (loaded from observations).
    pub last_read: Option<PriceAt>,
    /// Outcome of the last check (loaded from checks).
    pub last_outcome: Option<OutcomeKind>,
    /// Unix ms.
    pub created_at: i64,
    /// Kept by prices the user types: never checked by the scheduler.
    pub manual: bool,
}

impl Offer {
    /// Factory: a new, never-checked offer for a link, due now.
    #[must_use]
    pub fn new(link: &ProductLink, store: &str, interval_minutes: i64, now: i64) -> Self {
        Self {
            id: new_id(),
            url: link.url.clone(),
            host: link.host.clone(),
            store: store.to_owned(),
            title: None,
            seller: None,
            status: OfferStatus::Active,
            interval_minutes,
            next_check_at: now,
            consecutive_failures: 0,
            suspect_minor: None,
            last_read: None,
            last_outcome: None,
            created_at: now,
            manual: false,
        }
    }

    /// The link this offer reads.
    #[must_use]
    pub fn link(&self) -> ProductLink {
        ProductLink {
            url: self.url.clone(),
            host: self.host.clone(),
        }
    }

    /// Counts toward the best price: not dropped, in stock, read within two intervals.
    #[must_use]
    pub fn is_buyable(&self, now: i64) -> bool {
        self.status != OfferStatus::Dropped
            && self.last_outcome != Some(OutcomeKind::OutOfStock)
            && is_fresh(
                self.last_read.as_ref().map(|r| r.at),
                self.interval_minutes,
                now,
            )
    }

    /// Applies one check to this offer: price sanity, failure counting, `Broken` ⇄ `Active`, next check time.
    /// Returns the stored outcome and the observation to append, if the read was sane.
    pub(crate) fn record(
        &mut self,
        outcome: CheckOutcome,
        now: i64,
    ) -> (OutcomeKind, Option<Observation>) {
        if let Some(listing) = outcome.listing() {
            self.title = listing.title.clone().or(self.title.take());
            self.seller = listing.seller.clone().or(self.seller.take());
        }
        let mut kind = outcome.kind();
        let mut observation = None;
        if let CheckOutcome::Read {
            price, list_price, ..
        } = outcome
        {
            if self.is_jump(&price) && self.suspect_minor != Some(price.minor) {
                self.suspect_minor = Some(price.minor);
                kind = OutcomeKind::Suspicious;
            } else {
                self.suspect_minor = None;
                self.last_read = Some(PriceAt {
                    price: price.clone(),
                    at: now,
                });
                observation = Some((price, list_price));
            }
        }
        self.last_outcome = Some(kind);
        self.count(kind);
        self.next_check_at = now + self.delay_after(kind);
        (kind, observation)
    }

    /// Sanity policy: more than [`SANITY_JUMP_PERCENT`] away from the last good price.
    fn is_jump(&self, price: &Money) -> bool {
        self.last_read.as_ref().is_some_and(|last| {
            (price.minor - last.price.minor).abs() * 100 > last.price.minor * SANITY_JUMP_PERCENT
        })
    }

    fn count(&mut self, kind: OutcomeKind) {
        if kind.is_failure() {
            self.consecutive_failures += 1;
            if self.consecutive_failures >= BROKEN_AFTER && self.status == OfferStatus::Active {
                self.status = OfferStatus::Broken;
            }
        } else if matches!(kind, OutcomeKind::Read | OutcomeKind::OutOfStock) {
            self.consecutive_failures = 0;
            if self.status == OfferStatus::Broken {
                self.status = OfferStatus::Active;
            }
        }
    }

    /// Interval after a good check, a quick re-check after a suspicious one, doubling backoff after failures.
    fn delay_after(&self, kind: OutcomeKind) -> i64 {
        let interval = self.interval_minutes * MINUTE_MS;
        match kind {
            OutcomeKind::Suspicious => SUSPICIOUS_RECHECK_MS,
            k if k.is_failure() => interval
                .saturating_mul(1 << self.consecutive_failures.min(3))
                .min(interval.max(DAY_MS)),
            _ => interval,
        }
    }
}
