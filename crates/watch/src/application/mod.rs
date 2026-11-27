//! Use cases, as methods on the [`Watch`] facade. Network I/O always happens outside a transaction.

pub mod polite;

use std::sync::Arc;

use kernel::{Clock, HOUR_MS, Money, new_id};

use crate::{
    AlertRule, CheckOutcome, CheckRecord, HostProfile, ItemStatus, Offer, OfferStatus, OutcomeKind,
    Policy, PriceSource, PriceWindow, ProductIdentity, ProductLink, Result, Store, WatchError,
    WatchItem,
};

/// `Blocked` outcomes in a row from one host that open its circuit breaker.
pub const BREAKER_AFTER: u32 = 3;
/// How long an open breaker keeps a host quiet.
pub const BREAKER_COOLDOWN_MS: i64 = 6 * HOUR_MS;
/// "Pause store" in the UI.
pub const STORE_PAUSE_MS: i64 = 24 * HOUR_MS;

/// A link read without saving anything.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Preview {
    /// The canonical link.
    pub link: ProductLink,
    /// What the page said.
    pub outcome: CheckOutcome,
    /// Rung that answered.
    pub rung: u8,
    /// Fetch time.
    pub duration_ms: i64,
    /// Unix ms.
    pub at: i64,
}

/// Input of [`Watch::add_item`].
#[derive(Debug, Clone)]
pub struct NewItem {
    /// The link as pasted.
    pub url: String,
    /// Name chosen by the user.
    pub name: String,
    /// Goal price in minor units.
    pub target_minor: Option<i64>,
    /// Check interval.
    pub interval_minutes: i64,
}

struct Fetched {
    outcome: CheckOutcome,
    rung: u8,
    duration_ms: i64,
    /// The host's breaker was open: nothing was requested.
    skipped: bool,
}

/// The watch context's facade: every use case the shell calls.
pub struct Watch {
    store: Arc<dyn Store>,
    source: Arc<dyn PriceSource>,
    clock: Arc<dyn Clock>,
}

impl Watch {
    /// Wires the ports.
    pub fn new(store: Arc<dyn Store>, source: Arc<dyn PriceSource>, clock: Arc<dyn Clock>) -> Self {
        Self {
            store,
            source,
            clock,
        }
    }

    /// Reads a link without saving an item (the add flow's preview). Learns the host's rung.
    ///
    /// # Errors
    /// `InvalidLink`, or `Storage`.
    pub async fn preview_link(&self, raw: &str) -> Result<Preview> {
        let link = ProductLink::parse(raw).ok_or(WatchError::InvalidLink)?;
        let fetched = self.fetch(&link).await?;
        let at = self.clock.now_ms();
        if !fetched.skipped {
            let mut uow = self.store.begin()?;
            let profile = uow
                .host_profile(&link.host)?
                .unwrap_or_else(|| HostProfile::new(&link.host));
            uow.save_host_profile(&learn(profile, &fetched, at))?;
            uow.commit()?;
        }
        Ok(Preview {
            link,
            outcome: fetched.outcome,
            rung: fetched.rung,
            duration_ms: fetched.duration_ms,
            at,
        })
    }

    /// Adds an item from a link. The first check runs before saving (or reuses `preview` for the same link), and
    /// nothing is saved unless it read a price. Returns the new item's id.
    ///
    /// # Errors
    /// `InvalidLink`, `InvalidInput`, `NotReadable` when no price was read, or `Storage`.
    pub async fn add_item(&self, input: NewItem, preview: Option<Preview>) -> Result<String> {
        let link = ProductLink::parse(&input.url).ok_or(WatchError::InvalidLink)?;
        let name = input.name.trim();
        if name.is_empty() || name.chars().count() > 200 {
            return Err(WatchError::InvalidInput("name"));
        }
        if input.target_minor.is_some_and(|t| t <= 0) || input.interval_minutes <= 0 {
            return Err(WatchError::InvalidInput("target"));
        }
        let (outcome, rung, duration_ms) = match preview.filter(|p| p.link == link) {
            Some(p) => (p.outcome, p.rung, p.duration_ms),
            None => {
                let f = self.fetch(&link).await?;
                (f.outcome, f.rung, f.duration_ms)
            }
        };
        if outcome.kind() != OutcomeKind::Read {
            return Err(WatchError::NotReadable(outcome.kind()));
        }
        let now = self.clock.now_ms();
        let listing = outcome.listing().cloned().unwrap_or_default();
        let offer = Offer {
            id: new_id(),
            url: link.url.clone(),
            host: link.host.clone(),
            title: listing.title.clone(),
            seller: listing.seller.clone(),
            status: OfferStatus::Active,
            interval_minutes: input.interval_minutes,
            next_check_at: now,
            consecutive_failures: 0,
            suspect_minor: None,
            last_read: None,
            last_outcome: None,
            created_at: now,
        };
        let offer_id = offer.id.clone();
        let mut item = WatchItem {
            id: new_id(),
            name: name.to_owned(),
            identity: ProductIdentity {
                gtin: listing.gtin,
                brand: listing.brand,
                mpn: listing.mpn,
            },
            status: ItemStatus::Active,
            offers: vec![offer],
            rules: Vec::new(),
            bought: None,
            image_url: listing.image_url,
            created_at: now,
        };
        let window = PriceWindow::default();
        let recorded = item.record_outcome(&offer_id, outcome, &window, now)?;
        let mut rules = vec![AlertRule {
            id: new_id(),
            enabled: true,
            policy: Policy::NewLow,
            armed: true,
        }];
        if let Some(target) = input.target_minor {
            rules.insert(
                0,
                AlertRule {
                    id: new_id(),
                    enabled: true,
                    policy: Policy::BelowTarget { target },
                    armed: true,
                },
            );
        }
        item.set_rules(rules, &window, now);

        let mut uow = self.store.begin()?;
        uow.save_item(&item)?;
        uow.insert_check(&CheckRecord {
            id: new_id(),
            item_id: item.id.clone(),
            offer_id,
            kind: recorded.kind,
            rung,
            duration_ms,
            checked_at: now,
            observation: recorded.observation,
        })?;
        uow.commit()?;
        Ok(item.id)
    }

    /// Checks every live offer of an item now, one after the other.
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition` for an archived or bought item, or `Storage`.
    pub async fn check_item(&self, item_id: &str) -> Result<()> {
        let offers: Vec<(String, ProductLink)> = {
            let mut uow = self.store.begin()?;
            let item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
            if !matches!(item.status, ItemStatus::Active | ItemStatus::Paused) {
                return Err(WatchError::InvalidTransition);
            }
            item.offers
                .iter()
                .filter(|o| o.status != OfferStatus::Dropped)
                .map(|o| {
                    (
                        o.id.clone(),
                        ProductLink {
                            url: o.url.clone(),
                            host: o.host.clone(),
                        },
                    )
                })
                .collect()
        };
        for (offer_id, link) in offers {
            let fetched = self.fetch(&link).await?;
            if fetched.skipped {
                continue;
            }
            let now = self.clock.now_ms();
            let mut uow = self.store.begin()?;
            let mut item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
            let window = uow.price_window(item_id, now)?;
            let profile = uow
                .host_profile(&link.host)?
                .unwrap_or_else(|| HostProfile::new(&link.host));
            uow.save_host_profile(&learn(profile, &fetched, now))?;
            let recorded = item.record_outcome(&offer_id, fetched.outcome, &window, now)?;
            uow.insert_check(&CheckRecord {
                id: new_id(),
                item_id: item_id.to_owned(),
                offer_id,
                kind: recorded.kind,
                rung: fetched.rung,
                duration_ms: fetched.duration_ms,
                checked_at: now,
                observation: recorded.observation,
            })?;
            for alert in &recorded.alerts {
                uow.insert_alert(item_id, alert, now)?;
            }
            uow.save_item(&item)?;
            uow.commit()?;
        }
        Ok(())
    }

    /// Pauses an item.
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition`, `Storage`.
    pub fn set_paused(&self, item_id: &str, paused: bool) -> Result<()> {
        self.change(
            item_id,
            |item, _| if paused { item.pause() } else { item.resume() },
        )
    }

    /// Archives an item (kept with its history).
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition`, `Storage`.
    pub fn archive_item(&self, item_id: &str) -> Result<()> {
        self.change(item_id, |item, _| item.archive())
    }

    /// Marks an item bought at a price (minor units of the item's currency).
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition`, `InvalidInput`, `Storage`.
    pub fn mark_bought(&self, item_id: &str, price_paid_minor: i64) -> Result<()> {
        self.change(item_id, |item, now| {
            let currency = item
                .best_price(i64::MAX)
                .map_or_else(|| "BRL".to_owned(), |(_, p)| p.currency.clone());
            item.mark_bought(Money::new(price_paid_minor, currency), now)
        })
    }

    /// Replaces an item's goals.
    ///
    /// # Errors
    /// `NotFound`, `InvalidInput` for a non-positive target or percent out of 1..=90, `Storage`.
    pub fn update_rules(&self, item_id: &str, rules: Vec<AlertRule>) -> Result<()> {
        let valid = rules.iter().all(|r| match r.policy {
            Policy::BelowTarget { target } => target > 0,
            Policy::DropPercent {
                percent,
                window_days,
            } => (1..=90).contains(&percent) && (1..=365).contains(&window_days),
            Policy::NewLow | Policy::BackInStock => true,
        });
        if !valid {
            return Err(WatchError::InvalidInput("rules"));
        }
        let now = self.clock.now_ms();
        let mut uow = self.store.begin()?;
        let mut item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
        let window = uow.price_window(item_id, now)?;
        item.set_rules(rules, &window, now);
        uow.save_item(&item)?;
        uow.commit()
    }

    /// Marks every alert as seen.
    ///
    /// # Errors
    /// `Storage`.
    pub fn mark_alerts_seen(&self) -> Result<()> {
        let mut uow = self.store.begin()?;
        uow.mark_alerts_seen(self.clock.now_ms())?;
        uow.commit()
    }

    /// "Pause store 24 h": opens the host's breaker by hand.
    ///
    /// # Errors
    /// `Storage`.
    pub fn pause_store(&self, host: &str) -> Result<()> {
        self.change_host(host, |p, now| p.cooldown_until = Some(now + STORE_PAUSE_MS))
    }

    /// "Try with browser": closes the breaker and moves the host one rung up.
    ///
    /// # Errors
    /// `Storage`.
    pub fn retry_store(&self, host: &str) -> Result<()> {
        let max = self.source.max_rung();
        self.change_host(host, |p, _| {
            p.cooldown_until = None;
            p.blocked_streak = 0;
            p.rung = (p.rung + 1).min(max);
        })
    }

    fn change(
        &self,
        item_id: &str,
        f: impl FnOnce(&mut WatchItem, i64) -> Result<()>,
    ) -> Result<()> {
        let mut uow = self.store.begin()?;
        let mut item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
        f(&mut item, self.clock.now_ms())?;
        uow.save_item(&item)?;
        uow.commit()
    }

    fn change_host(&self, host: &str, f: impl FnOnce(&mut HostProfile, i64)) -> Result<()> {
        let mut uow = self.store.begin()?;
        let mut profile = uow
            .host_profile(host)?
            .unwrap_or_else(|| HostProfile::new(host));
        f(&mut profile, self.clock.now_ms());
        uow.save_host_profile(&profile)?;
        uow.commit()
    }

    /// Fetches at the host's learned rung, one rung up per `Blocked`. No transaction is open meanwhile.
    async fn fetch(&self, link: &ProductLink) -> Result<Fetched> {
        let profile = {
            let mut uow = self.store.begin()?;
            uow.host_profile(&link.host)?
                .unwrap_or_else(|| HostProfile::new(&link.host))
        };
        let start = self.clock.now_ms();
        let max = self.source.max_rung().max(1);
        let mut rung = profile.rung.clamp(1, max);
        if profile.cooldown_until.is_some_and(|until| until > start) {
            let outcome = CheckOutcome::Blocked {
                signal: "store_paused".into(),
            };
            return Ok(Fetched {
                outcome,
                rung,
                duration_ms: 0,
                skipped: true,
            });
        }
        let mut outcome = self.source.fetch(&link.url, rung).await;
        while matches!(outcome, CheckOutcome::Blocked { .. }) && rung < max {
            rung += 1;
            outcome = self.source.fetch(&link.url, rung).await;
        }
        Ok(Fetched {
            outcome,
            rung,
            duration_ms: self.clock.now_ms() - start,
            skipped: false,
        })
    }
}

/// The host's profile after one fetch: remember the rung that answered, count blocks, open the breaker.
fn learn(mut profile: HostProfile, fetched: &Fetched, now: i64) -> HostProfile {
    profile.rung = fetched.rung;
    match fetched.outcome {
        CheckOutcome::Blocked { .. } => {
            profile.blocked_streak += 1;
            if profile.blocked_streak >= BREAKER_AFTER {
                profile.cooldown_until = Some(now + BREAKER_COOLDOWN_MS);
                profile.blocked_streak = 0;
            }
        }
        CheckOutcome::Network => {}
        _ => profile.blocked_streak = 0,
    }
    profile
}
