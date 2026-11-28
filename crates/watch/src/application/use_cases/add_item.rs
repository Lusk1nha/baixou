//! AddItem: watch a product from a link. The first check runs before saving, and nothing is saved unless it read
//! a price.

use kernel::new_id;

use crate::{
    AlertRule, CheckRecord, Offer, OutcomeKind, Policy, PriceWindow, ProductLink, Result,
    WatchError, WatchItem,
};

use super::{super::Watch, preview_link::Preview};

/// Input of [`Watch::add_item`].
#[derive(Debug, Clone)]
pub struct NewItem {
    /// The link as pasted.
    pub url: String,
    /// Name chosen by the user.
    pub name: String,
    /// Goal price in minor units.
    pub target_minor: Option<i64>,
    /// Check interval.
    pub interval_minutes: i64,
}

impl NewItem {
    fn validate(&self) -> Result<ProductLink> {
        let link = ProductLink::parse(&self.url).ok_or(WatchError::InvalidLink)?;
        let name = self.name.trim();
        if name.is_empty() || name.chars().count() > 200 {
            return Err(WatchError::InvalidInput("name"));
        }
        if self.target_minor.is_some_and(|t| t <= 0) || self.interval_minutes <= 0 {
            return Err(WatchError::InvalidInput("target"));
        }
        Ok(link)
    }

    /// Default goals: the target the user picked, and "new low".
    fn rules(&self) -> Vec<AlertRule> {
        let target = self
            .target_minor
            .map(|target| Policy::BelowTarget { target });
        target
            .into_iter()
            .chain([Policy::NewLow])
            .map(|policy| AlertRule {
                id: new_id(),
                enabled: true,
                policy,
                armed: true,
            })
            .collect()
    }
}

impl Watch {
    /// Adds an item, reusing `preview` when it is for the same link. Returns the new item's id.
    ///
    /// # Errors
    /// `InvalidLink`, `InvalidInput`, `NotReadable` when no price was read, or `Storage`.
    pub async fn add_item(&self, input: NewItem, preview: Option<Preview>) -> Result<String> {
        let link = input.validate()?;
        let (outcome, rung, duration_ms) = match preview.filter(|p| p.link == link) {
            Some(p) => (p.outcome, p.rung, p.duration_ms),
            None => {
                let f = self.fetch(&link).await?;
                (f.outcome, f.rung, f.duration_ms)
            }
        };
        if outcome.kind() != OutcomeKind::Read {
            return Err(WatchError::NotReadable(outcome.kind()));
        }
        let now = self.clock.now_ms();
        let offer = Offer::new(
            &link,
            &self.source.store_name(&link),
            input.interval_minutes,
            now,
        );
        let offer_id = offer.id.clone();
        let listing = outcome.listing().cloned().unwrap_or_default();
        let mut item = WatchItem::new_product(&input.name, offer, &listing, now);
        let window = PriceWindow::default();
        let recorded = item.record_outcome(&offer_id, outcome, &window, now)?;
        item.set_rules(input.rules(), &window, now);

        let mut uow = self.storage.begin()?;
        uow.save_item(&item)?;
        uow.insert_check(&CheckRecord {
            id: new_id(),
            item_id: item.id.clone(),
            offer_id,
            kind: recorded.kind,
            rung,
            duration_ms,
            checked_at: now,
            observation: recorded.observation,
            manual: false,
        })?;
        uow.commit()?;
        tracing::info!(item_id = %item.id, host = %link.host, "item added");
        Ok(item.id)
    }
}
