//! RunDueChecks: what the scheduler runs every tick. State lives in the database (`next_check_at`), so a restart or
//! a suspend loses nothing: whatever became due while the machine was off is checked on the next tick (catch-up).

use std::collections::{HashMap, VecDeque};

use crate::{DueOffer, Result, application::checking::Checked};

use super::super::Watch;

/// What one run did.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct RunReport {
    /// Checks recorded.
    pub checked: usize,
    /// Checks skipped because the store's breaker was open.
    pub store_paused: usize,
    /// The run stopped because the machine is offline.
    pub offline: bool,
}

impl Watch {
    /// Checks every due offer, alternating stores so the per-host gap rarely makes anyone wait. Stops early when
    /// offline (nothing counts as a failure) or when `stop` says the app is quitting (the current check finishes).
    ///
    /// # Errors
    /// `Storage`.
    pub async fn run_due_checks(&self, stop: &(dyn Fn() -> bool + Sync)) -> Result<RunReport> {
        let due = {
            let mut uow = self.storage.begin()?;
            uow.due_offers(self.clock.now_ms())?
        };
        let mut report = RunReport::default();
        for offer in interleave_by_host(due) {
            if stop() {
                break;
            }
            match self
                .check_offer(&offer.item_id, &offer.offer_id, &offer.link)
                .await
            {
                Ok(Checked::Recorded) => report.checked += 1,
                Ok(Checked::StorePaused) => report.store_paused += 1,
                Ok(Checked::Offline) => {
                    report.offline = true;
                    break;
                }
                // One item failing (archived meanwhile, say) must not stop the others.
                Err(e) if !matches!(e, crate::WatchError::Storage(_)) => {
                    tracing::warn!(item_id = %offer.item_id, code = e.code(), "scheduled check failed");
                }
                Err(e) => return Err(e),
            }
        }
        Ok(report)
    }
}

/// Round-robin across hosts, keeping each host's order (most overdue first).
// ponytail: one check at a time; the per-host gap is paid only when a single store dominates the list. Run hosts
// concurrently if a long list makes a tick take minutes.
fn interleave_by_host(due: Vec<DueOffer>) -> Vec<DueOffer> {
    let mut order: Vec<String> = Vec::new();
    let mut queues: HashMap<String, VecDeque<DueOffer>> = HashMap::new();
    for offer in due {
        if !queues.contains_key(&offer.link.host) {
            order.push(offer.link.host.clone());
        }
        queues
            .entry(offer.link.host.clone())
            .or_default()
            .push_back(offer);
    }
    let mut out = Vec::new();
    while !queues.is_empty() {
        for host in &order {
            if let Some(queue) = queues.get_mut(host) {
                if let Some(offer) = queue.pop_front() {
                    out.push(offer);
                }
                if queue.is_empty() {
                    queues.remove(host);
                }
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ProductLink;

    fn due(host: &str, n: u8) -> DueOffer {
        DueOffer {
            item_id: format!("{host}{n}"),
            offer_id: format!("{host}{n}"),
            link: ProductLink {
                url: format!("https://{host}/{n}"),
                host: host.into(),
            },
        }
    }

    #[test]
    fn stores_alternate_and_keep_their_own_order() {
        let order = interleave_by_host(vec![
            due("a", 1),
            due("a", 2),
            due("a", 3),
            due("b", 1),
            due("c", 1),
            due("b", 2),
        ]);
        let ids: Vec<_> = order.iter().map(|o| o.item_id.as_str()).collect();
        assert_eq!(ids, ["a1", "b1", "c1", "a2", "b2", "a3"]);
    }
}
