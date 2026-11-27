//! MarkAlertsSeen. Delivery (DeliverAlerts, the outbox's consumer) arrives with the notifier in Phase 4.

use crate::Result;

use super::super::Watch;

impl Watch {
    /// Marks every alert as seen.
    ///
    /// # Errors
    /// `Storage`.
    pub fn mark_alerts_seen(&self) -> Result<()> {
        let mut uow = self.storage.begin()?;
        uow.mark_alerts_seen(self.clock.now_ms())?;
        uow.commit()
    }
}
