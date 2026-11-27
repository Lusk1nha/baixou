//! Health is derived from recent checks, never stored (docs/SOURCES.md, "Check outcomes and item health").

use crate::OutcomeKind;
use kernel::MINUTE_MS;

/// What the UI shows about an item or an offer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Health {
    /// Last good read within 2 intervals.
    Healthy,
    /// No good read for more than 2 intervals.
    Stale,
    /// The store blocked the last check.
    Blocked,
    /// The page had no price.
    PriceNotFound,
    /// The link no longer leads to the product.
    Gone,
    /// Unavailable.
    OutOfStock,
    /// The user paused it.
    Paused,
}

impl Health {
    /// Stable string, shared with the frontend.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Healthy => "healthy",
            Self::Stale => "stale",
            Self::Blocked => "blocked",
            Self::PriceNotFound => "price_not_found",
            Self::Gone => "gone",
            Self::OutOfStock => "out_of_stock",
            Self::Paused => "paused",
        }
    }
}

/// A good read is fresh for two check intervals.
#[must_use]
pub fn is_fresh(last_read_at: Option<i64>, interval_minutes: i64, now: i64) -> bool {
    last_read_at.is_some_and(|at| now - at <= 2 * interval_minutes * MINUTE_MS)
}

/// Health of one offer.
#[must_use]
pub fn offer_health(
    paused: bool,
    last_outcome: Option<OutcomeKind>,
    last_read_at: Option<i64>,
    interval_minutes: i64,
    now: i64,
) -> Health {
    if paused {
        return Health::Paused;
    }
    match last_outcome {
        Some(OutcomeKind::Blocked) => Health::Blocked,
        Some(OutcomeKind::PriceNotFound) => Health::PriceNotFound,
        Some(OutcomeKind::Gone) => Health::Gone,
        Some(OutcomeKind::OutOfStock) => Health::OutOfStock,
        _ if is_fresh(last_read_at, interval_minutes, now) => Health::Healthy,
        _ => Health::Stale,
    }
}

/// Health of an item from its offers' health, most recently checked first: healthy if any offer is.
#[must_use]
pub fn item_health(paused: bool, offers: impl IntoIterator<Item = Health>) -> Health {
    if paused {
        return Health::Paused;
    }
    let all: Vec<Health> = offers.into_iter().collect();
    if all.contains(&Health::Healthy) {
        Health::Healthy
    } else {
        all.first().copied().unwrap_or(Health::Stale)
    }
}
