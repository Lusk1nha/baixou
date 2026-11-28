//! Checking one offer, shared by "check now" and the scheduler: fetch outside any transaction (through the ladder),
//! ask the probe before blaming a store for a network error, record in one transaction, then publish events.

use kernel::new_id;

use crate::{
    CheckOutcome, CheckRecord, Offer, ProductLink, Result, WatchError, WatchEvent,
    application::ladder::{self, Fetched},
};

use super::Watch;

/// What happened to one offer check.
pub(crate) enum Checked {
    /// Recorded (any outcome).
    Recorded,
    /// The host's circuit breaker is open; nothing was requested.
    StorePaused,
    /// The store did not answer and neither did the internet; nothing was recorded.
    Offline,
}

impl Watch {
    pub(crate) async fn check_offer(
        &self,
        item_id: &str,
        offer_id: &str,
        link: &ProductLink,
    ) -> Result<Checked> {
        let fetched = self.fetch(link).await?;
        if fetched.skipped {
            tracing::info!(item_id, host = %link.host, "check skipped: store cooling down");
            return Ok(Checked::StorePaused);
        }
        if matches!(fetched.outcome, CheckOutcome::Network) && !self.probe.is_online().await {
            tracing::info!(item_id, host = %link.host, "offline: check not recorded");
            return Ok(Checked::Offline);
        }
        self.record_check(item_id, offer_id, link, fetched, None)?;
        Ok(Checked::Recorded)
    }

    /// Records a fetched check in one transaction, then publishes events. With `new_offer`, the offer is added to
    /// the item in the same transaction (AddOffer), so it never exists without its first read.
    pub(crate) fn record_check(
        &self,
        item_id: &str,
        offer_id: &str,
        link: &ProductLink,
        fetched: Fetched,
        new_offer: Option<Offer>,
    ) -> Result<bool> {
        let now = self.clock.now_ms();
        let mut uow = self.storage.begin()?;
        let mut item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
        let mut learned = false;
        if let Some(offer) = new_offer {
            item.add_offer(offer)?;
            learned = fetched
                .outcome
                .listing()
                .is_some_and(|l| item.learn_identity(l));
        }
        let window = uow.price_window(item_id, now)?;
        ladder::learn(uow.as_mut(), &link.host, &fetched, now)?;
        let recorded = item.record_outcome(offer_id, fetched.outcome, &window, now)?;
        // The item first: a new offer must exist before its check and alerts point at it.
        uow.save_item(&item)?;
        uow.insert_check(&CheckRecord {
            id: new_id(),
            item_id: item_id.to_owned(),
            offer_id: offer_id.to_owned(),
            kind: recorded.kind,
            rung: fetched.rung,
            duration_ms: fetched.duration_ms,
            checked_at: now,
            observation: recorded.observation,
            manual: false,
        })?;
        for alert in &recorded.alerts {
            uow.insert_alert(item_id, alert, now)?;
        }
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
        self.events.publish(WatchEvent::ItemChecked {
            item_id: item_id.to_owned(),
        });
        if !recorded.alerts.is_empty() {
            self.events.publish(WatchEvent::AlertsRaised {
                item_id: item_id.to_owned(),
                count: recorded.alerts.len(),
            });
        }
        Ok(learned)
    }
}
