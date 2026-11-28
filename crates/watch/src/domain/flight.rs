//! Flights (Phase 7, docs/SOURCES.md "Flights"; spike S3): a route watched over a window of departure dates. Its own
//! aggregate, not a kind of `WatchItem`: a flight has no store offers, identity or goals, and each check is one search
//! per date. Prices are BRL minor units.

use kernel::{DAY_MS, HOUR_MS};

use crate::{Result, WatchError};

/// Each date is one search, so the window is capped (S3).
pub const MAX_WINDOW_DAYS: i64 = 7;
/// Flights are checked less often than products: a window costs one request per date.
pub const FLIGHT_EVERY_MS: i64 = 12 * HOUR_MS;
/// When every search failed on the network, try again sooner than the full interval.
pub const FLIGHT_RETRY_MS: i64 = HOUR_MS;
/// An earlier date is worth up to this share more than the window's cheapest, in percent (S3: Rome, 1 vs 4 Oct).
// ponytail: one rule for everyone, mirrored in the frontend's `pickDay`; a per-flight preference if someone asks.
pub const PREFER_EARLY_PERCENT: i64 = 3;

/// What the user asked to watch.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewFlight {
    /// City or airport, as typed (Google understands city names best).
    pub origin: String,
    /// City or airport.
    pub destination: String,
    /// First departure date, `YYYY-MM-DD`.
    pub window_start: String,
    /// Last departure date.
    pub window_end: String,
    /// Days between going and coming back; `None` for one way.
    pub trip_days: Option<u16>,
    /// The departure date the person wants; the rest of the window is the "plus". `None` for watches made before
    /// exact dates existed (they keep the early-pick rule).
    pub target_date: Option<String>,
    /// Only flights leaving at or after this local time, `HH:MM`.
    pub depart_after: Option<String>,
    /// Adults.
    pub passengers: u8,
}

/// Most days around the wanted date that are also searched (7 searches at most: [`MAX_WINDOW_DAYS`]).
pub const MAX_FLEX_DAYS: u8 = 3;

/// What the person asked for, before it becomes a window: exact dates plus slack.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Trip {
    /// City or airport, as typed or picked.
    pub origin: String,
    /// City or airport.
    pub destination: String,
    /// The departure date wanted, `YYYY-MM-DD`.
    pub depart_date: String,
    /// The return date wanted; `None` for one way.
    pub return_date: Option<String>,
    /// Days searched either side of the departure (at most [`MAX_FLEX_DAYS`]).
    pub flex_days: u8,
    /// Only flights leaving at or after this local time, `HH:MM`.
    pub depart_after: Option<String>,
    /// Adults.
    pub passengers: u8,
}

impl NewFlight {
    /// The exact dates a person asked for, plus `flex_days` either side as the "plus": the target is the departure
    /// date, the window reaches `flex_days` around it (never into the past), and the trip length follows the return.
    ///
    /// # Errors
    /// `InvalidInput` naming the field.
    pub fn around(trip: Trip, now: i64) -> Result<Self> {
        let depart = day_number(&trip.depart_date).ok_or(WatchError::InvalidInput("date"))?;
        let trip_days = match trip.return_date.as_deref() {
            None => None,
            Some(back) => {
                let back = day_number(back).ok_or(WatchError::InvalidInput("date"))?;
                Some(
                    u16::try_from(back - depart)
                        .map_err(|_| WatchError::InvalidInput("trip_days"))?,
                )
            }
        };
        if trip.flex_days > MAX_FLEX_DAYS {
            return Err(WatchError::InvalidInput("window"));
        }
        let flex = i64::from(trip.flex_days);
        let start = (depart - flex).max(now.div_euclid(DAY_MS)).min(depart);
        Ok(Self {
            origin: trip.origin,
            destination: trip.destination,
            window_start: date_of(start),
            window_end: date_of(depart + flex),
            trip_days,
            target_date: Some(trip.depart_date),
            depart_after: trip.depart_after,
            passengers: trip.passengers,
        })
    }
}

/// Active or archived (never deleted).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FlightStatus {
    /// Checked on schedule.
    Active,
    /// Out of the list; its history stays.
    Archived,
}

impl FlightStatus {
    /// Stable string (`flight_watches.status`).
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Archived => "archived",
        }
    }

    /// Inverse of [`Self::as_str`].
    #[must_use]
    pub fn parse(text: &str) -> Self {
        if text == "archived" {
            Self::Archived
        } else {
            Self::Active
        }
    }
}

/// The aggregate.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FlightWatch {
    /// Id.
    pub id: String,
    /// What was asked.
    pub route: NewFlight,
    /// Active or archived.
    pub status: FlightStatus,
    /// Unix ms.
    pub created_at: i64,
    /// Unix ms of the next scheduled check.
    pub next_check_at: i64,
}

impl FlightWatch {
    /// Factory: checks the request. The first check is run right away by the caller, so the next one is a full
    /// interval later.
    ///
    /// # Errors
    /// `InvalidInput` naming the field.
    pub fn new(id: String, route: NewFlight, now: i64) -> Result<Self> {
        let route = NewFlight {
            origin: route.origin.trim().to_owned(),
            destination: route.destination.trim().to_owned(),
            ..route
        };
        if route.origin.is_empty() || route.destination.is_empty() {
            return Err(WatchError::InvalidInput("place"));
        }
        if route.origin.to_lowercase() == route.destination.to_lowercase() {
            return Err(WatchError::InvalidInput("same_place"));
        }
        let (Some(start), Some(end)) = (
            day_number(&route.window_start),
            day_number(&route.window_end),
        ) else {
            return Err(WatchError::InvalidInput("date"));
        };
        if start < now.div_euclid(DAY_MS) {
            return Err(WatchError::InvalidInput("date_past"));
        }
        if !(0..MAX_WINDOW_DAYS).contains(&(end - start)) {
            return Err(WatchError::InvalidInput("window"));
        }
        if route
            .target_date
            .as_deref()
            .is_some_and(|t| day_number(t).is_none_or(|t| !(start..=end).contains(&t)))
        {
            return Err(WatchError::InvalidInput("date"));
        }
        if route.trip_days.is_some_and(|d| !(1..=60).contains(&d)) {
            return Err(WatchError::InvalidInput("trip_days"));
        }
        if route.depart_after.as_deref().is_some_and(|t| !is_time(t)) {
            return Err(WatchError::InvalidInput("depart_after"));
        }
        if !(1..=9).contains(&route.passengers) {
            return Err(WatchError::InvalidInput("passengers"));
        }
        Ok(Self {
            id,
            route,
            status: FlightStatus::Active,
            created_at: now,
            next_check_at: now + FLIGHT_EVERY_MS,
        })
    }

    /// One search per departure date of the window, with its return date; the wanted date goes first, so a block
    /// in the middle of the window never costs the one date that matters.
    #[must_use]
    pub fn searches(&self) -> Vec<FlightQuery> {
        let (Some(start), Some(end)) = (
            day_number(&self.route.window_start),
            day_number(&self.route.window_end),
        ) else {
            return Vec::new();
        };
        let first = self.route.target_date.as_deref().and_then(day_number);
        let order = first
            .into_iter()
            .chain((start..=end).filter(move |d| Some(*d) != first));
        order
            .map(|day| FlightQuery {
                origin: self.route.origin.clone(),
                destination: self.route.destination.clone(),
                depart_date: date_of(day),
                return_date: self.route.trip_days.map(|d| date_of(day + i64::from(d))),
                passengers: self.route.passengers,
            })
            .collect()
    }

    /// The cheapest fare that respects the time filter.
    #[must_use]
    pub fn best_fare<'a>(&self, fares: &'a [Fare]) -> Option<&'a Fare> {
        fares
            .iter()
            .filter(|f| {
                self.route
                    .depart_after
                    .as_deref()
                    .is_none_or(|after| f.departs.as_str() >= after)
            })
            .min_by_key(|f| f.price_minor)
    }
}

/// One search: a route on one date.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FlightQuery {
    /// From.
    pub origin: String,
    /// To.
    pub destination: String,
    /// `YYYY-MM-DD`.
    pub depart_date: String,
    /// `None` for one way.
    pub return_date: Option<String>,
    /// Adults.
    pub passengers: u8,
}

/// One flight in the results.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Fare {
    /// Total for the trip (round trip when there is a return), BRL minor units.
    pub price_minor: i64,
    /// "Gol", "LATAM e Vueling".
    pub airline: String,
    /// 0 for direct.
    pub stops: u8,
    /// Local `HH:MM`.
    pub departs: String,
    /// Local `HH:MM`, maybe the next day.
    pub arrives: String,
}

/// Google's read of the price for the search (S3).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FlightVerdict {
    /// "Os preços estão baixos", with how much below normal when it says.
    Low(Option<i64>),
    /// "normais".
    Normal,
    /// "altos".
    High,
}

impl FlightVerdict {
    /// Stable string.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Low(_) => "low",
            Self::Normal => "normal",
            Self::High => "high",
        }
    }
}

/// What one search returned. Expected situations are values, like [`crate::CheckOutcome`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FlightOutcome {
    /// The results page, read.
    Fares {
        /// Every flight listed.
        fares: Vec<Fare>,
        /// Google's verdict, when shown.
        verdict: Option<FlightVerdict>,
    },
    /// A page without results (an unknown place, or no flights that day).
    NotFound,
    /// A block or a challenge page.
    Blocked {
        /// Short code, never page text.
        signal: String,
    },
    /// Timeout or connection error.
    Network,
}

impl FlightOutcome {
    /// Stable string (`flight_fares.outcome`).
    #[must_use]
    pub const fn kind(&self) -> &'static str {
        match self {
            Self::Fares { .. } => "read",
            Self::NotFound => "not_found",
            Self::Blocked { .. } => "blocked",
            Self::Network => "network",
        }
    }
}

/// One date's result in a check, as stored.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FlightDayResult {
    /// The search.
    pub query: FlightQuery,
    /// `read`, `not_found`, `blocked` or `network`.
    pub outcome: &'static str,
    /// The cheapest fare passing the filters, on a read.
    pub fare: Option<Fare>,
    /// The cheapest flights the page listed, cheapest first (at most [`LISTED_PER_DATE`]), on a read.
    pub listed: Vec<Fare>,
    /// Google's verdict, on a read.
    pub verdict: Option<FlightVerdict>,
}

/// The fare to show and alert on: the earliest date within [`PREFER_EARLY_PERCENT`] of the cheapest. `days` are in
/// date order; returns the index.
#[must_use]
pub fn pick_day(prices: &[Option<i64>]) -> Option<usize> {
    let cheapest = prices.iter().flatten().min()?;
    prices
        .iter()
        .position(|p| p.is_some_and(|p| p * 100 <= cheapest * (100 + PREFER_EARLY_PERCENT)))
}

/// The day a check is about: the wanted date when the watch has one (`None` when that date has no fare, so the
/// screen says so instead of quietly showing another day), else [`pick_day`]. `dates` and `prices` are parallel.
#[must_use]
pub fn choose_day(dates: &[&str], prices: &[Option<i64>], target: Option<&str>) -> Option<usize> {
    match target {
        Some(t) => dates
            .iter()
            .position(|d| *d == t)
            .filter(|i| prices.get(*i).is_some_and(Option::is_some)),
        None => pick_day(prices),
    }
}

/// How many of a date's flights are kept (the cheapest ones): enough to compare, not a copy of the page.
pub const LISTED_PER_DATE: usize = 10;

/// Google's verdict for the chosen date turned to "low" since the last check (or the first check already says it).
/// A flight alert on this complements [`is_new_low`], which never fires on the first check.
#[must_use]
pub fn verdict_turned_low(before: Option<&str>, now: Option<FlightVerdict>) -> bool {
    matches!(now, Some(FlightVerdict::Low(_))) && before != Some("low")
}

/// A flight alert fires on a real new low: the chosen price at least 1% under every earlier check's choice (the
/// step of D19), never on the first check, when there is nothing to compare with.
#[must_use]
pub fn is_new_low(earlier: &[i64], current: i64) -> bool {
    earlier
        .iter()
        .min()
        .is_some_and(|low| current * 100 <= low * 99)
}

fn is_time(text: &str) -> bool {
    let b = text.as_bytes();
    b.len() == 5
        && b[2] == b':'
        && text[..2].parse::<u8>().is_ok_and(|h| h < 24)
        && text[3..].parse::<u8>().is_ok_and(|m| m < 60)
}

/// `YYYY-MM-DD` to days since 1970-01-01 (Howard Hinnant's days-from-civil); `None` if it is not a real date.
#[must_use]
pub fn day_number(date: &str) -> Option<i64> {
    let mut parts = date.splitn(3, '-');
    let (y, m, d) = (
        parts.next()?.parse::<i64>().ok()?,
        parts.next()?.parse::<i64>().ok()?,
        parts.next()?.parse::<i64>().ok()?,
    );
    if date.len() != 10 || !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe - 719_468;
    (date_of(days) == date).then_some(days)
}

/// Days since 1970-01-01 to `YYYY-MM-DD`.
#[must_use]
pub fn date_of(day: i64) -> String {
    kernel::iso_utc(day * DAY_MS)[..10].to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_795_819_704_123; // 2026-11-27

    fn rome() -> NewFlight {
        NewFlight {
            origin: "São Paulo (GRU)".into(),
            destination: "Roma".into(),
            window_start: "2027-10-01".into(),
            window_end: "2027-10-07".into(),
            trip_days: Some(10),
            target_date: None,
            depart_after: None,
            passengers: 1,
        }
    }

    #[test]
    fn a_window_is_one_search_per_date_with_its_return() {
        let flight = FlightWatch::new("f".into(), rome(), NOW).unwrap_or_else(|e| panic!("{e}"));
        let searches = flight.searches();
        assert_eq!(searches.len(), 7);
        assert_eq!(searches[0].depart_date, "2027-10-01");
        assert_eq!(searches[6].return_date.as_deref(), Some("2027-10-17"));
        assert_eq!(flight.next_check_at, NOW + FLIGHT_EVERY_MS);
    }

    fn trip(depart: &str, back: Option<&str>, flex: u8) -> Trip {
        Trip {
            origin: "São Paulo (GRU)".into(),
            destination: "Calama (CJC)".into(),
            depart_date: depart.into(),
            return_date: back.map(Into::into),
            flex_days: flex,
            depart_after: None,
            passengers: 1,
        }
    }

    #[test]
    fn exact_dates_search_the_wanted_day_first_and_flex_days_around() {
        // The owner's trip: out 4 Feb, back 10 Feb, one day of slack either side.
        let route = |flex| NewFlight::around(trip("2027-02-04", Some("2027-02-10"), flex), NOW);
        let exact = FlightWatch::new("f".into(), route(0).unwrap_or_else(|e| panic!("{e}")), NOW)
            .unwrap_or_else(|e| panic!("{e}"));
        let q = exact.searches();
        assert_eq!(q.len(), 1);
        assert_eq!(
            (q[0].depart_date.as_str(), q[0].return_date.as_deref()),
            ("2027-02-04", Some("2027-02-10"))
        );
        let flex = FlightWatch::new("f".into(), route(1).unwrap_or_else(|e| panic!("{e}")), NOW)
            .unwrap_or_else(|e| panic!("{e}"));
        let dates: Vec<_> = flex.searches().into_iter().map(|q| q.depart_date).collect();
        assert_eq!(dates, ["2027-02-04", "2027-02-03", "2027-02-05"]);
        assert!(matches!(route(4), Err(WatchError::InvalidInput("window"))));
        // Back before going is not a trip.
        let bad = NewFlight::around(trip("2027-02-10", Some("2027-02-04"), 0), NOW);
        assert!(matches!(bad, Err(WatchError::InvalidInput("trip_days"))));
    }

    #[test]
    fn flex_never_reaches_into_the_past() {
        let near =
            NewFlight::around(trip("2026-11-28", None, 3), NOW).unwrap_or_else(|e| panic!("{e}"));
        assert_eq!(near.window_start, "2026-11-27");
    }

    #[test]
    fn the_wanted_day_is_the_pick_even_when_a_neighbour_is_cheaper() {
        let dates = ["2027-02-03", "2027-02-04", "2027-02-05"];
        let prices = [Some(250_000), Some(300_000), Some(280_000)];
        assert_eq!(choose_day(&dates, &prices, Some("2027-02-04")), Some(1));
        assert_eq!(
            choose_day(&dates, &[Some(1), None, Some(1)], Some("2027-02-04")),
            None
        );
        assert_eq!(choose_day(&dates, &prices, None), Some(0));
    }

    #[test]
    fn bad_requests_are_refused() {
        let bad = |f: NewFlight| match FlightWatch::new("f".into(), f, NOW) {
            Err(WatchError::InvalidInput(field)) => Some(field),
            _ => None,
        };
        assert_eq!(
            bad(NewFlight {
                window_end: "2027-10-08".into(),
                ..rome()
            }),
            Some("window")
        );
        assert_eq!(
            bad(NewFlight {
                window_start: "2026-11-01".into(),
                ..rome()
            }),
            Some("date_past")
        );
        assert_eq!(
            bad(NewFlight {
                window_end: "2027-02-30".into(),
                ..rome()
            }),
            Some("date")
        );
        assert_eq!(
            bad(NewFlight {
                destination: " são paulo (gru) ".into(),
                ..rome()
            }),
            Some("same_place")
        );
        assert_eq!(
            bad(NewFlight {
                depart_after: Some("7pm".into()),
                ..rome()
            }),
            Some("depart_after")
        );
    }

    #[test]
    fn dates_cross_months_and_leap_days() {
        assert_eq!(day_number("1970-01-01"), Some(0));
        assert_eq!(
            day_number("2028-02-29").map(|d| date_of(d + 1)),
            Some("2028-03-01".into())
        );
        assert_eq!(day_number("2027-02-29"), None);
    }

    #[test]
    fn the_time_filter_and_the_early_pick() {
        let flight = FlightWatch::new(
            "f".into(),
            NewFlight {
                depart_after: Some("19:00".into()),
                ..rome()
            },
            NOW,
        )
        .unwrap_or_else(|e| panic!("{e}"));
        let fare = |price, departs: &str| Fare {
            price_minor: price,
            airline: "LATAM".into(),
            stops: 1,
            departs: departs.into(),
            arrives: "06:39".into(),
        };
        let fares = [
            fare(320_600, "08:40"),
            fare(371_700, "22:45"),
            fare(321_200, "19:30"),
        ];
        assert_eq!(
            flight.best_fare(&fares).map(|f| f.price_minor),
            Some(321_200)
        );
        // S3 Rome: 1 Oct at 5.364 beats 4 Oct at 5.314; 10% more would not
        assert_eq!(
            pick_day(&[Some(536_400), Some(568_000), None, Some(531_400)]),
            Some(0)
        );
        assert_eq!(pick_day(&[Some(600_000), Some(531_400)]), Some(1));
        assert_eq!(pick_day(&[None, None]), None);
    }

    #[test]
    fn a_new_low_is_one_percent_under_every_earlier_check() {
        assert!(
            !is_new_low(&[], 300_000),
            "the first check only sets the bar"
        );
        assert!(is_new_low(&[321_200, 330_000], 317_900));
        assert!(
            !is_new_low(&[321_200], 319_000),
            "cents of noise are not news"
        );
        assert!(!is_new_low(&[321_200], 340_000));
    }
}

#[cfg(test)]
mod verdict_tests {
    use super::*;

    #[test]
    fn the_verdict_alert_fires_when_it_turns_low_and_not_while_it_stays_low() {
        let low = Some(FlightVerdict::Low(Some(74_500)));
        assert!(verdict_turned_low(None, low));
        assert!(verdict_turned_low(Some("normal"), low));
        assert!(!verdict_turned_low(Some("low"), low));
        assert!(!verdict_turned_low(
            Some("low"),
            Some(FlightVerdict::Normal)
        ));
        assert!(!verdict_turned_low(None, Some(FlightVerdict::High)));
        assert!(!verdict_turned_low(None, None));
    }
}
