//! CheckItem: check every live offer of an item now, one after the other. Each offer is fetched outside any
//! transaction, then recorded in one transaction: check, observation, item, alerts (outbox), host profile.

use kernel::new_id;

use crate::{
    CheckRecord, ItemStatus, OfferStatus, ProductLink, Result, WatchError, application::ladder,
};

use super::super::Watch;

impl Watch {
    /// Checks an item now.
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition` for an archived or bought item, or `Storage`.
    pub async fn check_item(&self, item_id: &str) -> Result<()> {
        for (offer_id, link) in self.live_offers(item_id)? {
            let fetched = self.fetch(&link).await?;
            if fetched.skipped {
                tracing::info!(item_id, host = %link.host, "check skipped: store cooling down");
                continue;
            }
            let now = self.clock.now_ms();
            let mut uow = self.storage.begin()?;
            let mut item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
            let window = uow.price_window(item_id, now)?;
            ladder::learn(uow.as_mut(), &link.host, &fetched, now)?;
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
            tracing::info!(
                item_id,
                host = %link.host,
                rung = fetched.rung,
                outcome = recorded.kind.as_str(),
                duration_ms = fetched.duration_ms,
                alerts = recorded.alerts.len(),
                "checked"
            );
        }
        Ok(())
    }

    fn live_offers(&self, item_id: &str) -> Result<Vec<(String, ProductLink)>> {
        let mut uow = self.storage.begin()?;
        let item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
        if !matches!(item.status, ItemStatus::Active | ItemStatus::Paused) {
            return Err(WatchError::InvalidTransition);
        }
        Ok(item
            .offers
            .iter()
            .filter(|o| o.status != OfferStatus::Dropped)
            .map(|o| (o.id.clone(), o.link()))
            .collect())
    }
}
