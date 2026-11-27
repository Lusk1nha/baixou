//! The `WatchItem` aggregate: the product the user wants, with one offer per store (D15).

use kernel::{DAY_MS, MINUTE_MS, Money};

use super::{
    health::is_fresh,
    identity::ProductIdentity,
    outcome::{CheckOutcome, OutcomeKind},
    rules::{AlertKind, AlertRule, Facts, Policy, PriceWindow},
};
use crate::{Result, WatchError};

/// Consecutive failures that turn an offer `Broken`.
pub const BROKEN_AFTER: u32 = 3;
/// A read further than this from the offer's last good price is `Suspicious` (percent).
pub const SANITY_JUMP_PERCENT: i64 = 40;
/// Re-check delay after a suspicious read.
pub const SUSPICIOUS_RECHECK_MS: i64 = 15 * MINUTE_MS;

/// Item lifecycle.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ItemStatus {
    /// Checked on schedule.
    Active,
    /// Kept, not checked.
    Paused,
    /// Hidden, kept with its history.
    Archived,
    /// The user bought it.
    Bought,
}

impl ItemStatus {
    /// Stable string.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Paused => "paused",
            Self::Archived => "archived",
            Self::Bought => "bought",
        }
    }

    /// Inverse of [`Self::as_str`].
    #[must_use]
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Active, Self::Paused, Self::Archived, Self::Bought]
            .into_iter()
            .find(|s| s.as_str() == text)
    }
}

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

/// One place the price is read (a store link). The unit that gets checked.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Offer {
    /// Offer id.
    pub id: String,
    /// Canonical URL.
    pub url: String,
    /// Host without `www.`.
    pub host: String,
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
}

impl Offer {
    fn is_buyable(&self, now: i64) -> bool {
        self.status != OfferStatus::Dropped
            && self.last_outcome != Some(OutcomeKind::OutOfStock)
            && is_fresh(
                self.last_read.as_ref().map(|r| r.at),
                self.interval_minutes,
                now,
            )
    }
}

/// When the user bought it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bought {
    /// Price paid.
    pub price_paid: Money,
    /// Unix ms.
    pub at: i64,
}

/// An alert to write to the outbox in the check's transaction.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewAlert {
    /// The rule that fired; `None` for `ItemBroken`.
    pub rule_id: Option<String>,
    /// Kind.
    pub kind: AlertKind,
    /// Best price when it fired.
    pub price_minor: Option<i64>,
    /// The offer that set the best price (or the one that broke).
    pub offer_id: String,
}

/// What recording one check produced, for the repository to persist.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Recorded {
    /// Stored outcome (`Suspicious` when the sanity policy rejected the read).
    pub kind: OutcomeKind,
    /// Price and list price to append to the history, for a sane read.
    pub observation: Option<(Money, Option<Money>)>,
    /// Alerts that fired.
    pub alerts: Vec<NewAlert>,
}

/// The aggregate root.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WatchItem {
    /// Item id.
    pub id: String,
    /// Display name.
    pub name: String,
    /// Identifiers for matching.
    pub identity: ProductIdentity,
    /// Lifecycle.
    pub status: ItemStatus,
    /// Stores.
    pub offers: Vec<Offer>,
    /// Goals.
    pub rules: Vec<AlertRule>,
    /// Set when bought.
    pub bought: Option<Bought>,
    /// Store image URL (not downloaded yet).
    pub image_url: Option<String>,
    /// Unix ms.
    pub created_at: i64,
}

impl WatchItem {
    /// The lowest fresh in-stock price across offers, with its offer.
    #[must_use]
    pub fn best_price(&self, now: i64) -> Option<(&Offer, &Money)> {
        // ponytail: compares minor units across offers; every store is BRL today. Check the currency when one is not.
        self.offers
            .iter()
            .filter(|o| o.is_buyable(now))
            .filter_map(|o| o.last_read.as_ref().map(|r| (o, &r.price)))
            .min_by_key(|(_, p)| p.minor)
    }

    fn all_offers_broken(&self) -> bool {
        let mut live = self
            .offers
            .iter()
            .filter(|o| o.status != OfferStatus::Dropped)
            .peekable();
        live.peek().is_some() && live.all(|o| o.status == OfferStatus::Broken)
    }

    /// Records one check of one offer: the only way a check changes an item.
    ///
    /// # Errors
    /// `NotFound` for an unknown or dropped offer; `InvalidTransition` for an archived or bought item.
    pub fn record_outcome(
        &mut self,
        offer_id: &str,
        outcome: CheckOutcome,
        window: &PriceWindow,
        now: i64,
    ) -> Result<Recorded> {
        if !matches!(self.status, ItemStatus::Active | ItemStatus::Paused) {
            return Err(WatchError::InvalidTransition);
        }
        let was_broken = self.all_offers_broken();
        let offer = self
            .offers
            .iter_mut()
            .find(|o| o.id == offer_id && o.status != OfferStatus::Dropped)
            .ok_or(WatchError::NotFound)?;

        if let Some(listing) = outcome.listing() {
            offer.title = listing.title.clone().or(offer.title.take());
            offer.seller = listing.seller.clone().or(offer.seller.take());
        }
        let mut kind = outcome.kind();
        let mut observation = None;
        if let CheckOutcome::Read {
            price, list_price, ..
        } = outcome
        {
            let jump = offer.last_read.as_ref().is_some_and(|last| {
                (price.minor - last.price.minor).abs() * 100
                    > last.price.minor * SANITY_JUMP_PERCENT
            });
            if jump && offer.suspect_minor != Some(price.minor) {
                offer.suspect_minor = Some(price.minor);
                kind = OutcomeKind::Suspicious;
            } else {
                offer.suspect_minor = None;
                offer.last_read = Some(PriceAt {
                    price: price.clone(),
                    at: now,
                });
                observation = Some((price, list_price));
            }
        }
        offer.last_outcome = Some(kind);

        if kind.is_failure() {
            offer.consecutive_failures += 1;
            if offer.consecutive_failures >= BROKEN_AFTER && offer.status == OfferStatus::Active {
                offer.status = OfferStatus::Broken;
            }
        } else if matches!(kind, OutcomeKind::Read | OutcomeKind::OutOfStock) {
            offer.consecutive_failures = 0;
            if offer.status == OfferStatus::Broken {
                offer.status = OfferStatus::Active;
            }
        }
        let interval = offer.interval_minutes * MINUTE_MS;
        offer.next_check_at = now
            + match kind {
                OutcomeKind::Suspicious => SUSPICIOUS_RECHECK_MS,
                k if k.is_failure() => {
                    let backoff = interval.saturating_mul(1 << offer.consecutive_failures.min(3));
                    backoff.min(interval.max(DAY_MS))
                }
                _ => interval,
            };
        let offer_id = offer.id.clone();

        let mut alerts = Vec::new();
        if !was_broken && self.all_offers_broken() {
            alerts.push(NewAlert {
                rule_id: None,
                kind: AlertKind::ItemBroken,
                price_minor: None,
                offer_id: offer_id.clone(),
            });
        }
        if kind == OutcomeKind::Read {
            alerts.extend(self.evaluate_rules(window, now));
        } else if kind == OutcomeKind::OutOfStock && self.best_price(now).is_none() {
            for rule in &mut self.rules {
                if rule.policy == Policy::BackInStock {
                    rule.armed = true;
                }
            }
        }
        Ok(Recorded {
            kind,
            observation,
            alerts,
        })
    }

    fn evaluate_rules(&mut self, window: &PriceWindow, now: i64) -> Vec<NewAlert> {
        let best = self.best_price(now).map(|(o, p)| (o.id.clone(), p.minor));
        let facts = Facts {
            best: best.as_ref().map(|(_, p)| *p),
            window,
            now,
        };
        let mut fired = Vec::new();
        for rule in self.rules.iter_mut().filter(|r| r.enabled) {
            if rule.policy.holds(facts) {
                if rule.armed
                    && let Some((offer_id, price)) = &best
                {
                    fired.push(NewAlert {
                        rule_id: Some(rule.id.clone()),
                        kind: rule.policy.alert_kind(),
                        price_minor: Some(*price),
                        offer_id: offer_id.clone(),
                    });
                }
                rule.armed = false;
            } else {
                rule.armed = true;
            }
        }
        fired
    }

    /// Replaces the goals. Kept rules keep their armed state; new ones start disarmed if they already hold, so
    /// setting a goal the price already meets does not fire.
    pub fn set_rules(&mut self, rules: Vec<AlertRule>, window: &PriceWindow, now: i64) {
        let best = self.best_price(now).map(|(_, p)| p.minor);
        let facts = Facts { best, window, now };
        self.rules = rules
            .into_iter()
            .map(|mut rule| {
                rule.armed = self
                    .rules
                    .iter()
                    .find(|old| old.id == rule.id && old.policy == rule.policy)
                    .map_or_else(|| !rule.policy.holds(facts), |old| old.armed);
                rule
            })
            .collect();
    }

    /// Active → Paused.
    ///
    /// # Errors
    /// `InvalidTransition` from any other state.
    pub fn pause(&mut self) -> Result<()> {
        self.transition(ItemStatus::Active, ItemStatus::Paused)
    }

    /// Paused → Active.
    ///
    /// # Errors
    /// `InvalidTransition` from any other state.
    pub fn resume(&mut self) -> Result<()> {
        self.transition(ItemStatus::Paused, ItemStatus::Active)
    }

    fn transition(&mut self, from: ItemStatus, to: ItemStatus) -> Result<()> {
        if self.status != from {
            return Err(WatchError::InvalidTransition);
        }
        self.status = to;
        Ok(())
    }

    /// Active | Paused → Archived (kept, hidden).
    ///
    /// # Errors
    /// `InvalidTransition` when already archived or bought.
    pub fn archive(&mut self) -> Result<()> {
        if !matches!(self.status, ItemStatus::Active | ItemStatus::Paused) {
            return Err(WatchError::InvalidTransition);
        }
        self.status = ItemStatus::Archived;
        Ok(())
    }

    /// Active | Paused → Bought.
    ///
    /// # Errors
    /// `InvalidTransition` when already archived or bought; `InvalidInput` for a non-positive price.
    pub fn mark_bought(&mut self, price_paid: Money, now: i64) -> Result<()> {
        if !matches!(self.status, ItemStatus::Active | ItemStatus::Paused) {
            return Err(WatchError::InvalidTransition);
        }
        if price_paid.minor <= 0 {
            return Err(WatchError::InvalidInput("price_paid"));
        }
        self.status = ItemStatus::Bought;
        self.bought = Some(Bought {
            price_paid,
            at: now,
        });
        Ok(())
    }
}
