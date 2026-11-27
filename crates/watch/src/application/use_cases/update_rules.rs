//! UpdateRules: replace an item's goals.

use crate::{AlertRule, Policy, Result, WatchError};

use super::super::Watch;

impl Watch {
    /// Replaces the goals; kept goals keep their armed state.
    ///
    /// # Errors
    /// `NotFound`, `InvalidInput` for a non-positive target, a percent outside 1..=90 or a window outside 1..=365
    /// days, `Storage`.
    pub fn update_rules(&self, item_id: &str, rules: Vec<AlertRule>) -> Result<()> {
        if !rules.iter().all(|r| is_valid(&r.policy)) {
            return Err(WatchError::InvalidInput("rules"));
        }
        let now = self.clock.now_ms();
        let mut uow = self.storage.begin()?;
        let mut item = uow.item(item_id)?.ok_or(WatchError::NotFound)?;
        let window = uow.price_window(item_id, now)?;
        item.set_rules(rules, &window, now);
        uow.save_item(&item)?;
        uow.commit()
    }
}

fn is_valid(policy: &Policy) -> bool {
    match *policy {
        Policy::BelowTarget { target } => target > 0,
        Policy::DropPercent {
            percent,
            window_days,
        } => (1..=90).contains(&percent) && (1..=365).contains(&window_days),
        Policy::NewLow | Policy::BackInStock => true,
    }
}
