//! PreviewLink: read a pasted link without saving an item (the add flow's preview).

use crate::{CheckOutcome, ProductLink, Result, WatchError, application::ladder};

use super::super::Watch;

/// A link read without saving anything.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Preview {
    /// The canonical link.
    pub link: ProductLink,
    /// Store display name.
    pub store: String,
    /// What the page said.
    pub outcome: CheckOutcome,
    /// Rung that answered.
    pub rung: u8,
    /// Fetch time.
    pub duration_ms: i64,
    /// Unix ms.
    pub at: i64,
}

impl Watch {
    /// Reads a link and learns the host's rung; saves no item.
    ///
    /// # Errors
    /// `InvalidLink`, or `Storage`.
    pub async fn preview_link(&self, raw: &str) -> Result<Preview> {
        let link = ProductLink::parse(raw).ok_or(WatchError::InvalidLink)?;
        let fetched = self.fetch(&link).await?;
        let at = self.clock.now_ms();
        tracing::info!(
            host = %link.host,
            rung = fetched.rung,
            outcome = fetched.outcome.kind().as_str(),
            duration_ms = fetched.duration_ms,
            "previewed"
        );
        if !fetched.skipped {
            let mut uow = self.storage.begin()?;
            ladder::learn(uow.as_mut(), &link.host, &fetched, at)?;
            uow.commit()?;
        }
        Ok(Preview {
            store: self.source.store_name(&link),
            link,
            outcome: fetched.outcome,
            rung: fetched.rung,
            duration_ms: fetched.duration_ms,
            at,
        })
    }
}
