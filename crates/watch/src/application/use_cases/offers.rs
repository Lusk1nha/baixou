//! AddOffer, DropOffer: another store's link for the same item (D15), added by hand; or a store taken out.

use crate::{
    Offer, OutcomeKind, ProductLink, Result, WatchError, WatchEvent, application::ladder::Fetched,
};

use super::{super::Watch, preview_link::Preview};

/// Interval for an item whose offers say nothing (cannot happen for a saved item; kept as a safe default).
const DEFAULT_INTERVAL_MINUTES: i64 = 360;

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
    ) -> Result<String> {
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
        self.record_check(item_id, &offer_id, &link, fetched, Some(offer))?;
        tracing::info!(item_id, host = %link.host, "offer added");
        Ok(offer_id)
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
}
