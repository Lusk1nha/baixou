//! AddOffer, DropOffer: another store's link for the same item (D15), added by hand; or a store taken out.

use kernel::{Money, new_id};

use crate::{
    CheckRecord, Offer, OutcomeKind, ProductLink, Result, WatchError, WatchEvent,
    application::ladder::Fetched,
};

use super::{super::Watch, preview_link::Preview};

/// An offer just added.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Added {
    /// The new offer's id (empty when the candidate was already an offer).
    pub offer_id: String,
    /// The store's page taught the item a barcode or model code it did not have: searching the other stores
    /// again can now find more (docs/SOURCES.md, "Learning from accepted offers").
    pub learned: bool,
}

/// Interval for an item whose offers say nothing (cannot happen for a saved item; kept as a safe default).
const DEFAULT_INTERVAL_MINUTES: i64 = 360;
/// A typed price counts as fresh for two of these (a week), then the store shows as stale.
const MANUAL_INTERVAL_MINUTES: i64 = 7 * 24 * 60;

impl Watch {
    /// Adds a store link to an item, reusing `preview` when it is for the same link. Like adding an item, the
    /// link is read first and nothing is saved unless it shows a price. Returns the new offer's id.
    ///
    /// # Errors
    /// `InvalidLink`, `NotFound`, `InvalidTransition`, `DuplicateOffer` (checked before any request),
    /// `NotReadable` when no price was read, or `Storage`.
    pub async fn add_offer(
        &self,
        item_id: &str,
        url: &str,
        preview: Option<Preview>,
    ) -> Result<Added> {
        let link = ProductLink::parse(url).ok_or(WatchError::InvalidLink)?;
        let interval = {
            let mut uow = self.storage.begin()?;
            let mut item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
            let interval = item.interval_minutes().unwrap_or(DEFAULT_INTERVAL_MINUTES);
            item.add_offer(Offer::new(&link, "", interval, 0))?;
            interval
        };
        let fetched = match preview.filter(|p| p.link == link) {
            Some(p) => Fetched {
                outcome: p.outcome,
                rung: p.rung,
                duration_ms: p.duration_ms,
                skipped: false,
            },
            None => self.fetch(&link).await?,
        };
        if fetched.skipped {
            return Err(WatchError::NotReadable(OutcomeKind::Blocked));
        }
        if fetched.outcome.kind() != OutcomeKind::Read {
            return Err(WatchError::NotReadable(fetched.outcome.kind()));
        }
        let offer = Offer::new(
            &link,
            &self.source.store_name(&link),
            interval,
            self.clock.now_ms(),
        );
        let offer_id = offer.id.clone();
        let learned = self.record_check(item_id, &offer_id, &link, fetched, Some(offer))?;
        tracing::info!(item_id, host = %link.host, learned, "offer added");
        Ok(Added { offer_id, learned })
    }

    /// Stops checking one store of an item; its history stays.
    ///
    /// # Errors
    /// `NotFound`, `LastOffer`, `Storage`.
    pub fn drop_offer(&self, item_id: &str, offer_id: &str) -> Result<()> {
        self.change_item(item_id, |item, _| item.drop_offer(offer_id))?;
        self.events.publish(WatchEvent::ItemChecked {
            item_id: item_id.to_owned(),
        });
        Ok(())
    }

    /// Records a price the user typed for one store of an item (a store the app cannot read, or one it read
    /// wrong). It goes through the same sanity and alert rules as a read, but is stored as `manual`. The next
    /// scheduled check of a readable store replaces it.
    ///
    /// # Errors
    /// `InvalidInput` unless `price_minor` is positive; `NotFound`, `InvalidTransition`, `Storage`.
    pub fn set_manual_price(&self, item_id: &str, offer_id: &str, price_minor: i64) -> Result<()> {
        self.record_manual(item_id, offer_id, price_minor, None)
    }

    /// Adds a store the app cannot read, kept by the price the user types. No request is made; the offer is never
    /// scheduled, so its price changes only when the user types a new one (and it stops counting as buyable after
    /// two weeks without one). Returns the new offer's id.
    ///
    /// # Errors
    /// `InvalidLink`, `InvalidInput` unless the price is positive, `NotFound`, `InvalidTransition`,
    /// `DuplicateOffer`, `Storage`.
    pub fn add_manual_offer(&self, item_id: &str, url: &str, price_minor: i64) -> Result<String> {
        let link = ProductLink::parse(url).ok_or(WatchError::InvalidLink)?;
        let mut offer = Offer::new(
            &link,
            &self.source.store_name(&link),
            MANUAL_INTERVAL_MINUTES,
            self.clock.now_ms(),
        );
        offer.manual = true;
        let offer_id = offer.id.clone();
        self.record_manual(item_id, &offer_id, price_minor, Some(offer))?;
        Ok(offer_id)
    }

    fn record_manual(
        &self,
        item_id: &str,
        offer_id: &str,
        price_minor: i64,
        new_offer: Option<Offer>,
    ) -> Result<()> {
        let now = self.clock.now_ms();
        let mut uow = self.storage.begin()?;
        let mut item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
        if let Some(offer) = new_offer {
            item.add_offer(offer)?;
        }
        let currency = item
            .offers
            .iter()
            .find(|o| o.id == offer_id)
            .and_then(|o| o.last_read.as_ref())
            .map_or_else(|| "BRL".to_owned(), |r| r.price.currency.clone());
        let window = uow.price_window(item_id, now)?;
        let recorded =
            item.record_manual(offer_id, Money::new(price_minor, currency), &window, now)?;
        uow.save_item(&item)?;
        uow.insert_check(&CheckRecord {
            id: new_id(),
            item_id: item_id.to_owned(),
            offer_id: offer_id.to_owned(),
            kind: recorded.kind,
            rung: 0,
            duration_ms: 0,
            checked_at: now,
            observation: recorded.observation,
            manual: true,
        })?;
        for alert in &recorded.alerts {
            uow.insert_alert(item_id, alert, now)?;
        }
        uow.commit()?;
        tracing::info!(item_id, alerts = recorded.alerts.len(), "manual price");
        self.events.publish(WatchEvent::ItemChecked {
            item_id: item_id.to_owned(),
        });
        if !recorded.alerts.is_empty() {
            self.events.publish(WatchEvent::AlertsRaised {
                item_id: item_id.to_owned(),
                count: recorded.alerts.len(),
            });
        }
        Ok(())
    }
}
