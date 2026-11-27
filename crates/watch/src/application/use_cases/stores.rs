//! PauseStore, RetryStore: the user's hand on a host's circuit breaker and rung.

use crate::{HostProfile, Result, application::ladder};

use super::super::Watch;

impl Watch {
    /// "Pause store 24 h".
    ///
    /// # Errors
    /// `Storage`.
    pub fn pause_store(&self, host: &str) -> Result<()> {
        self.change_host(host, |p, now| p.pause(now))
    }

    /// "Try with browser": closes the breaker and moves the host one rung up.
    ///
    /// # Errors
    /// `Storage`.
    pub fn retry_store(&self, host: &str) -> Result<()> {
        let max = self.source.max_rung();
        self.change_host(host, |p, _| p.retry_one_rung_up(max))
    }

    fn change_host(&self, host: &str, f: impl FnOnce(&mut HostProfile, i64)) -> Result<()> {
        let mut uow = self.storage.begin()?;
        let mut profile = ladder::host_profile(uow.as_mut(), host)?;
        f(&mut profile, self.clock.now_ms());
        uow.save_host_profile(&profile)?;
        uow.commit()
    }
}
