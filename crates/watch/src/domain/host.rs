//! `HostProfile`: what Baixou learned about one store host. Owns the fetch-ladder rung and the circuit breaker's
//! states (closed → open for a cooldown → closed), so the rules live in one tested place (docs/SOURCES.md).

use kernel::HOUR_MS;

use super::outcome::OutcomeKind;

/// `Blocked` outcomes in a row from one host that open its circuit breaker.
pub const BREAKER_AFTER: u32 = 3;
/// How long an open breaker keeps a host quiet.
pub const BREAKER_COOLDOWN_MS: i64 = 6 * HOUR_MS;
/// "Pause store" in the UI.
pub const STORE_PAUSE_MS: i64 = 24 * HOUR_MS;

/// Per-host fetch state.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HostProfile {
    /// Host without `www.`.
    pub host: String,
    /// Fetch-ladder rung to start at.
    pub rung: u8,
    /// `Blocked` outcomes in a row, across items.
    pub blocked_streak: u32,
    /// Breaker open until this instant (unix ms).
    pub cooldown_until: Option<i64>,
}

impl HostProfile {
    /// Factory: a host never seen, rung 1, breaker closed.
    #[must_use]
    pub fn new(host: &str) -> Self {
        Self {
            host: host.to_owned(),
            rung: 1,
            blocked_streak: 0,
            cooldown_until: None,
        }
    }

    /// Breaker open: no requests to this host now.
    #[must_use]
    pub fn is_cooling_down(&self, now: i64) -> bool {
        self.cooldown_until.is_some_and(|until| until > now)
    }

    /// Learns from one fetch: remember the rung that answered, count blocks, open the breaker after
    /// [`BREAKER_AFTER`]. A network error says nothing about the store.
    pub fn after_fetch(&mut self, rung: u8, outcome: OutcomeKind, now: i64) {
        self.rung = rung;
        match outcome {
            OutcomeKind::Blocked => {
                self.blocked_streak += 1;
                if self.blocked_streak >= BREAKER_AFTER {
                    self.cooldown_until = Some(now + BREAKER_COOLDOWN_MS);
                    self.blocked_streak = 0;
                }
            }
            OutcomeKind::Network => {}
            _ => self.blocked_streak = 0,
        }
    }

    /// "Pause store 24 h".
    pub fn pause(&mut self, now: i64) {
        self.cooldown_until = Some(now + STORE_PAUSE_MS);
    }

    /// "Try with browser": close the breaker and move one rung up, up to `max_rung`.
    pub fn retry_one_rung_up(&mut self, max_rung: u8) {
        self.cooldown_until = None;
        self.blocked_streak = 0;
        self.rung = (self.rung + 1).min(max_rung);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn three_blocks_open_the_breaker_and_a_read_resets_the_count() {
        let mut p = HostProfile::new("amazon.com.br");
        p.after_fetch(1, OutcomeKind::Blocked, 0);
        p.after_fetch(2, OutcomeKind::Read, 0);
        assert_eq!((p.rung, p.blocked_streak), (2, 0));
        for _ in 0..2 {
            p.after_fetch(2, OutcomeKind::Blocked, 0);
        }
        p.after_fetch(2, OutcomeKind::Network, 0);
        assert!(!p.is_cooling_down(0), "network errors do not count");
        p.after_fetch(2, OutcomeKind::Blocked, 0);
        assert!(p.is_cooling_down(BREAKER_COOLDOWN_MS - 1));
        assert!(!p.is_cooling_down(BREAKER_COOLDOWN_MS));
        p.retry_one_rung_up(2);
        assert_eq!(
            (p.rung, p.is_cooling_down(0)),
            (2, false),
            "capped at the top rung"
        );
    }
}
