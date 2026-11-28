//! DeliverAlerts: the outbox's consumer, run by the notifier task. Reads undelivered alerts per channel, sends each
//! outside any transaction, records delivery per channel. A failed send stays in the outbox for the next round.
//! TestNotification sends a sample through one channel.

use crate::{
    AlertKind, AlertNotice, DELIVERY_MAX_AGE_MS, Notifier, Result, WatchError,
    domain::notice::one_per_check,
};

use super::super::Watch;

impl Watch {
    /// Delivers pending alerts through every channel. In quiet hours nothing is sent; alerts wait. Returns how many
    /// notifications went out.
    ///
    /// # Errors
    /// `Storage`.
    pub async fn deliver_alerts(&self, channels: &[&dyn Notifier], quiet: bool) -> Result<usize> {
        if quiet {
            return Ok(0);
        }
        let mut sent = 0;
        for channel in channels {
            let since = self.clock.now_ms() - DELIVERY_MAX_AGE_MS;
            let pending = {
                let mut uow = self.storage.begin()?;
                uow.pending_alerts(channel.channel(), since)?
            };
            for (notice, covered) in one_per_check(pending) {
                if let Err(reason) = channel.send(&notice).await {
                    tracing::warn!(channel = channel.channel(), %reason, "delivery failed; retrying next round");
                    break;
                }
                let mut uow = self.storage.begin()?;
                for alert_id in &covered {
                    uow.mark_delivered(alert_id, channel.channel(), self.clock.now_ms())?;
                }
                uow.commit()?;
                sent += 1;
            }
        }
        Ok(sent)
    }

    /// Sends a sample alert through one channel (Settings → "Enviar teste").
    ///
    /// # Errors
    /// `Notify` when the channel fails.
    pub async fn test_notification(&self, channel: &dyn Notifier) -> Result<()> {
        let sample = AlertNotice {
            alert_id: "test".into(),
            item_id: "test".into(),
            item_name: "PlayStation 5".into(),
            store: "Baixou".into(),
            url: String::new(),
            kind: AlertKind::BelowTarget,
            price_minor: Some(379_900),
            previous_minor: Some(429_900),
            created_at: self.clock.now_ms(),
        };
        channel.send(&sample).await.map_err(WatchError::Notify)
    }
}
