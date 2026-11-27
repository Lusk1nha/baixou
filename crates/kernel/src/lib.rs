//! Shared base for every crate: ids, money, clock and time formatting. Depends on no adapter.

use std::{
    future::Future,
    pin::Pin,
    sync::atomic::{AtomicI64, Ordering},
    time::{SystemTime, UNIX_EPOCH},
};

/// A boxed future, so ports with async methods stay object-safe without a macro crate.
pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// A new time-ordered id (uuidv7), as text.
#[must_use]
pub fn new_id() -> String {
    uuid::Uuid::now_v7().to_string()
}

/// An amount in integer minor units (centavos) of an ISO 4217 currency. Never floats.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Money {
    /// Minor units, e.g. 428900 for R$ 4.289,00.
    pub minor: i64,
    /// ISO 4217 code, e.g. `BRL`.
    pub currency: String,
}

impl Money {
    /// An amount in a currency.
    #[must_use]
    pub fn new(minor: i64, currency: impl Into<String>) -> Self {
        Self {
            minor,
            currency: currency.into(),
        }
    }

    /// Reais (or any currency) to minor units, from the decimal text a store publishes ("4289", "2564.05",
    /// "4.499,00" is not accepted here: callers normalise first). `None` unless positive with at most 2 decimals.
    #[must_use]
    pub fn parse_decimal(text: &str, currency: &str) -> Option<Self> {
        let text = text.trim();
        let (whole, frac) = text.split_once('.').unwrap_or((text, ""));
        if whole.is_empty() || !whole.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        if frac.len() > 2 && !frac[2..].bytes().all(|b| b == b'0') {
            return None;
        }
        if !frac.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let frac2 = format!("{:0<2}", &frac[..frac.len().min(2)]);
        let minor = whole
            .parse::<i64>()
            .ok()?
            .checked_mul(100)?
            .checked_add(frac2.parse::<i64>().ok()?)?;
        let currency = currency.trim().to_ascii_uppercase();
        (minor > 0 && currency.len() == 3 && currency.bytes().all(|b| b.is_ascii_uppercase()))
            .then(|| Self::new(minor, currency))
    }
}

/// Source of "now" in unix milliseconds (UTC), injected so tests never read the wall clock.
pub trait Clock: Send + Sync {
    /// Current time in unix milliseconds.
    fn now_ms(&self) -> i64;
}

/// The real clock.
#[derive(Debug, Clone, Copy, Default)]
pub struct SystemClock;

impl Clock for SystemClock {
    fn now_ms(&self) -> i64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
    }
}

/// A clock tests move by hand.
#[derive(Debug, Default)]
pub struct FixedClock(AtomicI64);

impl FixedClock {
    /// A clock stopped at `ms`.
    #[must_use]
    pub fn at(ms: i64) -> Self {
        Self(AtomicI64::new(ms))
    }

    /// Moves the clock forward.
    pub fn advance(&self, ms: i64) {
        self.0.fetch_add(ms, Ordering::SeqCst);
    }
}

impl Clock for FixedClock {
    fn now_ms(&self) -> i64 {
        self.0.load(Ordering::SeqCst)
    }
}

/// One minute, one hour and one day in milliseconds.
pub const MINUTE_MS: i64 = 60_000;
/// One hour in milliseconds.
pub const HOUR_MS: i64 = 60 * MINUTE_MS;
/// One day in milliseconds.
pub const DAY_MS: i64 = 24 * HOUR_MS;

/// Unix milliseconds to `2026-11-27T22:44:51.000Z` (what the frontend parses).
#[must_use]
pub fn iso_utc(ms: i64) -> String {
    let days = ms.div_euclid(DAY_MS);
    let rem = ms.rem_euclid(DAY_MS);
    // Civil-from-days, Howard Hinnant's algorithm.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{:03}Z",
        rem / HOUR_MS,
        rem % HOUR_MS / MINUTE_MS,
        rem % MINUTE_MS / 1000,
        rem % 1000
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn iso_matches_known_instants() {
        assert_eq!(iso_utc(0), "1970-01-01T00:00:00.000Z");
        assert_eq!(iso_utc(951_782_400_000), "2000-02-29T00:00:00.000Z");
        assert_eq!(iso_utc(1_795_819_704_123), "2026-11-27T22:48:24.123Z");
    }

    #[test]
    fn decimal_prices_become_minor_units() {
        assert_eq!(
            Money::parse_decimal("4289", "BRL"),
            Some(Money::new(428_900, "BRL"))
        );
        assert_eq!(
            Money::parse_decimal("2564.05", "brl"),
            Some(Money::new(256_405, "BRL"))
        );
        assert_eq!(
            Money::parse_decimal("2699.00", "BRL"),
            Some(Money::new(269_900, "BRL"))
        );
        assert_eq!(
            Money::parse_decimal("19.9", "BRL"),
            Some(Money::new(1990, "BRL"))
        );
        assert_eq!(
            Money::parse_decimal("19.900", "BRL"),
            Some(Money::new(1990, "BRL"))
        );
        for bad in ["0", "-5", "abc", "1.234,56", "", "1.999", "1e3"] {
            assert_eq!(Money::parse_decimal(bad, "BRL"), None, "{bad}");
        }
        assert_eq!(Money::parse_decimal("10", "R$"), None);
    }
}
