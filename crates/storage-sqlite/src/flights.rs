//! The flights screen's read side: each active watch with its last check per date and the chosen price over checks.

use kernel::iso_utc;
use rusqlite::Connection;
use serde::Serialize;
use watch::{FLIGHT_EVERY_MS, Result, pick_day};

use crate::Database;

/// `FlightWatch` in the frontend's `domain/flight.ts`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FlightView {
    pub id: String,
    pub origin: String,
    pub destination: String,
    pub window_start: String,
    pub window_end: String,
    pub trip_days: Option<i64>,
    pub depart_after: Option<String>,
    pub passengers: i64,
    /// `healthy | stale | blocked | price_not_found`.
    pub health: &'static str,
    pub last_checked_at: Option<String>,
    pub verdict: Option<String>,
    pub verdict_amount: Option<i64>,
    pub days: Vec<FlightDayView>,
    pub history: Vec<FlightPricePoint>,
}

/// One departure date of the last check.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FlightDayView {
    pub depart_date: String,
    pub return_date: Option<String>,
    pub fare: Option<FareView>,
}

/// The cheapest fare of a date that passed the filters.
#[derive(Debug, Clone, Serialize)]
pub struct FareView {
    pub price: i64,
    pub airline: String,
    pub stops: i64,
    pub departs: String,
    pub arrives: String,
}

/// The chosen price at one check.
#[derive(Debug, Clone, Serialize)]
pub struct FlightPricePoint {
    pub at: String,
    pub price: Option<i64>,
}

struct Row {
    checked_at: i64,
    depart_date: String,
    return_date: Option<String>,
    outcome: String,
    fare: Option<FareView>,
    verdict: Option<String>,
    verdict_minor: Option<i64>,
}

impl Database {
    /// Active flight watches, soonest window first.
    ///
    /// # Errors
    /// `Storage`.
    pub fn flights(&self, now: i64) -> Result<Vec<FlightView>> {
        self.read(|c| {
            let mut stmt = c.prepare_cached(
                "SELECT id, origin, destination, window_start, window_end, trip_days, depart_after, passengers
                 FROM flight_watches WHERE status = 'active' ORDER BY window_start, created_at",
            )?;
            let watches = stmt
                .query_map([], |r| {
                    Ok(FlightView {
                        id: r.get(0)?,
                        origin: r.get(1)?,
                        destination: r.get(2)?,
                        window_start: r.get(3)?,
                        window_end: r.get(4)?,
                        trip_days: r.get(5)?,
                        depart_after: r.get(6)?,
                        passengers: r.get(7)?,
                        health: "stale",
                        last_checked_at: None,
                        verdict: None,
                        verdict_amount: None,
                        days: Vec::new(),
                        history: Vec::new(),
                    })
                })?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            watches.into_iter().map(|w| fill(c, w, now)).collect()
        })
    }
}

/// Adds the checks: the last one as `days`, every one as a `history` point (the price `pick_day` chooses).
fn fill(c: &Connection, mut view: FlightView, now: i64) -> rusqlite::Result<FlightView> {
    let mut stmt = c.prepare_cached(
        "SELECT checked_at, depart_date, return_date, outcome, price_minor, airline, stops, departs, arrives, verdict,
                verdict_minor
         FROM flight_fares WHERE flight_id = ?1 ORDER BY checked_at, depart_date",
    )?;
    let rows = stmt
        .query_map([&view.id], |r| {
            let price: Option<i64> = r.get(4)?;
            Ok(Row {
                checked_at: r.get(0)?,
                depart_date: r.get(1)?,
                return_date: r.get(2)?,
                outcome: r.get(3)?,
                fare: match price {
                    Some(price) => Some(FareView {
                        price,
                        airline: r.get(5)?,
                        stops: r.get(6)?,
                        departs: r.get(7)?,
                        arrives: r.get(8)?,
                    }),
                    None => None,
                },
                verdict: r.get(9)?,
                verdict_minor: r.get(10)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    // ponytail: every check is read to draw the history; keep the last N checks if a watch runs for years.
    for check in rows.chunk_by(|a, b| a.checked_at == b.checked_at) {
        let prices: Vec<Option<i64>> = check
            .iter()
            .map(|r| r.fare.as_ref().map(|f| f.price))
            .collect();
        view.history.push(FlightPricePoint {
            at: iso_utc(check[0].checked_at),
            price: pick_day(&prices).and_then(|i| prices[i]),
        });
    }
    let Some(last) = rows.chunk_by(|a, b| a.checked_at == b.checked_at).last() else {
        return Ok(view);
    };
    let checked_at = last[0].checked_at;
    let prices: Vec<Option<i64>> = last
        .iter()
        .map(|r| r.fare.as_ref().map(|f| f.price))
        .collect();
    let chosen = pick_day(&prices).map(|i| &last[i]);
    view.health = if now - checked_at > 2 * FLIGHT_EVERY_MS {
        "stale"
    } else if chosen.is_some() {
        "healthy"
    } else if last.iter().any(|r| r.outcome == "blocked") {
        "blocked"
    } else {
        "price_not_found"
    };
    view.last_checked_at = Some(iso_utc(checked_at));
    view.verdict = chosen.and_then(|r| r.verdict.clone());
    view.verdict_amount = chosen.and_then(|r| r.verdict_minor);
    view.days = last
        .iter()
        .map(|r| FlightDayView {
            depart_date: r.depart_date.clone(),
            return_date: r.return_date.clone(),
            fare: r.fare.clone(),
        })
        .collect();
    Ok(view)
}
