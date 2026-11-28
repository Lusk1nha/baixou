//! CheckItem ("check now"): check every live offer of an item, one after the other.

use crate::{
    ItemStatus, OfferStatus, ProductLink, Result, WatchError, application::checking::Checked,
};

use super::super::Watch;

impl Watch {
    /// Checks an item now.
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition` for an archived or bought item, `Offline` when the store and the internet
    /// are both unreachable (nothing is recorded), or `Storage`.
    pub async fn check_item(&self, item_id: &str) -> Result<()> {
        for (offer_id, link) in self.live_offers(item_id)? {
            if let Checked::Offline = self.check_offer(item_id, &offer_id, &link).await? {
                return Err(WatchError::Offline);
            }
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
            .filter(|o| o.status != OfferStatus::Dropped && !o.manual)
            .map(|o| (o.id.clone(), o.link()))
            .collect())
    }
}
