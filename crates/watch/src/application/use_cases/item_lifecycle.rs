//! PauseItem, ResumeItem, ArchiveItem, MarkBought: state-machine moves of the item.

use kernel::Money;

use crate::{Result, WatchError, WatchItem};

use super::super::Watch;

impl Watch {
    /// Pauses or resumes an item.
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition`, `Storage`.
    pub fn set_paused(&self, item_id: &str, paused: bool) -> Result<()> {
        self.change_item(
            item_id,
            |item, _| if paused { item.pause() } else { item.resume() },
        )
    }

    /// Archives an item (kept with its history).
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition`, `Storage`.
    pub fn archive_item(&self, item_id: &str) -> Result<()> {
        self.change_item(item_id, |item, _| item.archive())
    }

    /// Marks an item bought at a price (minor units of the item's currency).
    ///
    /// # Errors
    /// `NotFound`, `InvalidTransition`, `InvalidInput`, `Storage`.
    pub fn mark_bought(&self, item_id: &str, price_paid_minor: i64) -> Result<()> {
        self.change_item(item_id, |item, now| {
            let currency = item
                .best_price(i64::MAX)
                .map_or_else(|| "BRL".to_owned(), |(_, p)| p.currency.clone());
            item.mark_bought(Money::new(price_paid_minor, currency), now)
        })
    }

    /// Loads an item, applies one aggregate method and saves it, in one transaction.
    pub(crate) fn change_item(
        &self,
        item_id: &str,
        f: impl FnOnce(&mut WatchItem, i64) -> Result<()>,
    ) -> Result<()> {
        let mut uow = self.storage.begin()?;
        let mut item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
        f(&mut item, self.clock.now_ms())?;
        uow.save_item(&item)?;
        uow.commit()
    }
}
