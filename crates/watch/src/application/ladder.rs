//! The fetch ladder (docs/SOURCES.md): start at the host's learned rung, move one rung up per `Blocked`, skip a
//! host whose circuit breaker is open. No transaction is open while fetching.

use crate::{CheckOutcome, HostProfile, ProductLink, Result, UNSUPPORTED_STORE, UnitOfWork};

use super::Watch;

/// One fetch through the ladder.
pub(crate) struct Fetched {
    pub outcome: CheckOutcome,
    pub rung: u8,
    pub duration_ms: i64,
    /// The host's breaker was open: nothing was requested, nothing is recorded.
    pub skipped: bool,
}

impl Watch {
    pub(crate) async fn fetch(&self, link: &ProductLink) -> Result<Fetched> {
        let profile = {
            let mut uow = self.storage.begin()?;
            host_profile(uow.as_mut(), &link.host)?
        };
        let start = self.clock.now_ms();
        let max = self.source.max_rung().max(1);
        let mut rung = profile.rung.clamp(1, max);
        if profile.is_cooling_down(start) {
            let outcome = CheckOutcome::Blocked {
                signal: "store_paused".into(),
            };
            return Ok(Fetched {
                outcome,
                rung,
                duration_ms: 0,
                skipped: true,
            });
        }
        let mut outcome = self.source.fetch(&link.url, rung).await;
        // A known-unsupported store is not climbed: a heavier rung changes nothing and costs the per-store gap.
        while matches!(&outcome, CheckOutcome::Blocked { signal } if signal != UNSUPPORTED_STORE)
            && rung < max
        {
            tracing::info!(host = %link.host, from = rung, "blocked, climbing one rung");
            rung += 1;
            outcome = self.source.fetch(&link.url, rung).await;
        }
        Ok(Fetched {
            outcome,
            rung,
            duration_ms: self.clock.now_ms() - start,
            skipped: false,
        })
    }
}

/// The saved profile of a host, or a fresh one.
pub(crate) fn host_profile(uow: &mut dyn UnitOfWork, host: &str) -> Result<HostProfile> {
    Ok(uow
        .host_profile(host)?
        .unwrap_or_else(|| HostProfile::new(host)))
}

/// Records what one fetch taught about its host, inside the caller's transaction.
pub(crate) fn learn(
    uow: &mut dyn UnitOfWork,
    host: &str,
    fetched: &Fetched,
    now: i64,
) -> Result<()> {
    let mut profile = host_profile(uow, host)?;
    profile.after_fetch(fetched.rung, fetched.outcome.kind(), now);
    uow.save_host_profile(&profile)
}
