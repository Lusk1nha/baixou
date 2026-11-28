//! ChangeCheckInterval: Settings → "Checar a cada".

use crate::{Result, WatchError};

use super::super::Watch;

impl Watch {
    /// Applies a new interval to every live offer. Their next check times keep running; the new interval counts
    /// from the next check.
    ///
    /// # Errors
    /// `InvalidInput` outside 1..=48 hours, `Storage`.
    pub fn change_check_interval(&self, hours: u8) -> Result<()> {
        if !(1..=48).contains(&hours) {
            return Err(WatchError::InvalidInput("interval"));
        }
        let mut uow = self.storage.begin()?;
        uow.set_interval_all(i64::from(hours) * 60)?;
        uow.commit()
    }
}
