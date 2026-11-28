//! The `WatchItem` aggregate: the product the user wants, with one offer per store (D15).

use kernel::{Money, new_id};

use super::{
    identity::ProductIdentity,
    offer::{Observation, Offer, OfferStatus},
    outcome::{CheckOutcome, Listing, OutcomeKind},
    rules::{AlertKind, AlertRule, Facts, Policy, PriceWindow},
};
use crate::{Result, WatchError};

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
    pub observation: Option<Observation>,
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
    /// Factory: a new product item from its first offer and what the page said about it. Goals are added with
    /// [`Self::set_rules`] after the first read is recorded, so a goal the price already meets does not fire.
    #[must_use]
    pub fn new_product(name: &str, offer: Offer, listing: &Listing, now: i64) -> Self {
        Self {
            id: new_id(),
            name: name.trim().to_owned(),
            identity: ProductIdentity {
                gtin: listing.gtin.clone(),
                brand: listing.brand.clone(),
                mpn: listing.mpn.clone(),
            },
            status: ItemStatus::Active,
            offers: vec![offer],
            rules: Vec::new(),
            bought: None,
            image_url: listing.image_url.clone(),
            created_at: now,
        }
    }

    /// Takes the identifiers a new store's page gives away when the item lacks them (a store that shows the
    /// barcode or model code teaches the item what the next search can use). Never replaces one it has: a conflict
    /// is the matching policy's business. Returns whether a GTIN or model code was learned.
    pub fn learn_identity(&mut self, listing: &Listing) -> bool {
        let mut learned = false;
        if self.identity.gtin.is_none() && listing.gtin.is_some() {
            self.identity.gtin.clone_from(&listing.gtin);
            learned = true;
        }
        if self.identity.mpn.is_none() && listing.mpn.is_some() {
            self.identity.mpn.clone_from(&listing.mpn);
            learned = true;
        }
        if self.identity.brand.is_none() {
            self.identity.brand.clone_from(&listing.brand);
        }
        learned
    }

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

        let (kind, observation) = offer.record(outcome, now);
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

    /// Records a price the user typed for one offer: a fresh read, accepted whatever its distance from the last one
    /// (the person typing it is the second opinion the sanity check waits for). Alert rules run as for a store read.
    ///
    /// # Errors
    /// `InvalidInput` unless positive; `NotFound`, `InvalidTransition` as [`Self::record_outcome`].
    pub fn record_manual(
        &mut self,
        offer_id: &str,
        price: Money,
        window: &PriceWindow,
        now: i64,
    ) -> Result<Recorded> {
        if price.minor <= 0 {
            return Err(WatchError::InvalidInput("price"));
        }
        if let Some(o) = self.offers.iter_mut().find(|o| o.id == offer_id) {
            o.suspect_minor = Some(price.minor);
        }
        let outcome = CheckOutcome::Read {
            price,
            list_price: None,
            listing: Listing::default(),
        };
        self.record_outcome(offer_id, outcome, window, now)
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
                // A new low re-fires by itself, each step lower (see `Policy::NewLow`).
                if (rule.armed || rule.policy == Policy::NewLow)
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

    /// Adds another store's offer (D15). Checked right away by the caller, so its first read is recorded with it.
    ///
    /// # Errors
    /// `InvalidTransition` for an archived or bought item; `DuplicateOffer` when a live offer has the same link.
    pub fn add_offer(&mut self, offer: Offer) -> Result<()> {
        if !matches!(self.status, ItemStatus::Active | ItemStatus::Paused) {
            return Err(WatchError::InvalidTransition);
        }
        if self
            .offers
            .iter()
            .any(|o| o.status != OfferStatus::Dropped && o.url == offer.url)
        {
            return Err(WatchError::DuplicateOffer);
        }
        self.offers.push(offer);
        Ok(())
    }

    /// Active | Broken → Dropped: no longer checked, history kept. The last live offer cannot be dropped.
    ///
    /// # Errors
    /// `NotFound` for an unknown or already dropped offer; `LastOffer` when it is the only one left.
    pub fn drop_offer(&mut self, offer_id: &str) -> Result<()> {
        let live = self
            .offers
            .iter()
            .filter(|o| o.status != OfferStatus::Dropped)
            .count();
        let offer = self
            .offers
            .iter_mut()
            .find(|o| o.id == offer_id && o.status != OfferStatus::Dropped)
            .ok_or(WatchError::NotFound)?;
        if live == 1 {
            return Err(WatchError::LastOffer);
        }
        offer.status = OfferStatus::Dropped;
        Ok(())
    }

    /// Check interval for a new offer: the item's current one.
    #[must_use]
    pub fn interval_minutes(&self) -> Option<i64> {
        self.offers
            .iter()
            .find(|o| o.status != OfferStatus::Dropped)
            .map(|o| o.interval_minutes)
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
