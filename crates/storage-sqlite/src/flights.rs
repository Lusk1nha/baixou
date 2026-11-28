//! The flights screen's read side: each active watch with its last check per date and the chosen price over checks.

use kernel::iso_utc;
use rusqlite::{Connection, OptionalExtension};
use serde::Serialize;
use watch::{FLIGHT_EVERY_MS, Result, choose_day};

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
    /// The departure date the person wants; `None` for watches from before exact dates.
    pub target_date: Option<String>,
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
    /// `read | not_found | blocked | network`: why `fare` is empty.
    pub outcome: String,
    /// Every flight kept for this date at the last check, cheapest first (empty for the older checks).
    pub options: Vec<FareView>,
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

/// The index of the day a check is about (see `watch::choose_day`).
fn chosen(check: &[Row], target: Option<&str>) -> Option<usize> {
    let prices: Vec<Option<i64>> = check
        .iter()
        .map(|r| r.fare.as_ref().map(|f| f.price))
        .collect();
    let dates: Vec<&str> = check.iter().map(|r| r.depart_date.as_str()).collect();
    choose_day(&dates, &prices, target)
}

struct Row {
    id: String,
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
                &format!("SELECT {WATCH_COLUMNS} FROM flight_watches WHERE status = 'active' ORDER BY window_start, created_at"),
            )?;
            let watches = stmt
                .query_map([], watch_row)?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            watches.into_iter().map(|w| fill(c, w, now)).collect()
        })
    }
}

const WATCH_COLUMNS: &str = "id, origin, destination, window_start, window_end, trip_days, depart_after, passengers, target_date";

fn watch_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<FlightView> {
    Ok(FlightView {
        id: r.get(0)?,
        origin: r.get(1)?,
        destination: r.get(2)?,
        window_start: r.get(3)?,
        window_end: r.get(4)?,
        trip_days: r.get(5)?,
        depart_after: r.get(6)?,
        passengers: r.get(7)?,
        target_date: r.get(8)?,
        health: "stale",
        last_checked_at: None,
        verdict: None,
        verdict_amount: None,
        days: Vec::new(),
        history: Vec::new(),
    })
}

/// The flight page: the card's fields plus every check (each date's fare) and the route's alerts.
#[derive(Debug, Clone, Serialize)]
pub struct FlightDetail {
    /// What the card shows.
    #[serde(flatten)]
    pub summary: FlightView,
    /// Every check, oldest first.
    pub checks: Vec<FlightCheckView>,
    /// The route's alerts, newest first.
    pub alerts: Vec<FlightAlertView>,
}

/// One check: what each departure date cost then.
#[derive(Debug, Clone, Serialize)]
pub struct FlightCheckView {
    pub at: String,
    pub verdict: Option<String>,
    pub days: Vec<FlightDayView>,
}

/// A new-low alert of the route.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FlightAlertView {
    /// `new_low` or `verdict_low` (for the latter, `previous_price` is how far below normal Google says it is).
    pub kind: String,
    pub at: String,
    pub price: i64,
    pub previous_price: i64,
}

impl Database {
    /// One flight watch with its whole history; `None` for an unknown id. Archived watches open too.
    ///
    /// # Errors
    /// `Storage`.
    pub fn flight_detail(&self, id: &str, now: i64) -> Result<Option<FlightDetail>> {
        self.read(|c| {
            let Some(view) = c
                .query_row(
                    &format!("SELECT {WATCH_COLUMNS} FROM flight_watches WHERE id = ?1"),
                    [id],
                    watch_row,
                )
                .optional()?
            else {
                return Ok(None);
            };
            let summary = fill(c, view, now)?;
            let checks = rows(c, id)?
                .chunk_by(|a, b| a.checked_at == b.checked_at)
                .map(|check| {
                    FlightCheckView {
                        at: iso_utc(check[0].checked_at),
                        verdict: chosen(check, summary.target_date.as_deref())
                            .and_then(|i| check[i].verdict.clone()),
                        days: check.iter().map(day_view).collect(),
                    }
                })
                .collect();
            let mut stmt = c.prepare_cached(
                "SELECT created_at, price_minor, previous_minor, kind FROM flight_alerts WHERE flight_id = ?1
                 ORDER BY created_at DESC",
            )?;
            let alerts = stmt
                .query_map([id], |r| {
                    Ok(FlightAlertView {
                        kind: r.get(3)?,
                        at: iso_utc(r.get(0)?),
                        price: r.get(1)?,
                        previous_price: r.get(2)?,
                    })
                })?
                .collect::<rusqlite::Result<_>>()?;
            Ok(Some(FlightDetail {
                summary,
                checks,
                alerts,
            }))
        })
    }
}

fn day_view(r: &Row) -> FlightDayView {
    FlightDayView {
        depart_date: r.depart_date.clone(),
        return_date: r.return_date.clone(),
        fare: r.fare.clone(),
        outcome: r.outcome.clone(),
        options: Vec::new(),
    }
}

/// The flights kept for one date of a check, cheapest first.
fn options(c: &Connection, fare_id: &str) -> rusqlite::Result<Vec<FareView>> {
    let mut stmt = c.prepare_cached(
        "SELECT price_minor, airline, stops, departs, arrives FROM flight_options WHERE fare_id = ?1
         ORDER BY price_minor, departs",
    )?;
    stmt.query_map([fare_id], |r| {
        Ok(FareView {
            price: r.get(0)?,
            airline: r.get(1)?,
            stops: r.get(2)?,
            departs: r.get(3)?,
            arrives: r.get(4)?,
        })
    })?
    .collect()
}

/// Every stored date result of a flight, by check then date.
fn rows(c: &Connection, flight_id: &str) -> rusqlite::Result<Vec<Row>> {
    let mut stmt = c.prepare_cached(
        "SELECT checked_at, depart_date, return_date, outcome, price_minor, airline, stops, departs, arrives, verdict,
                verdict_minor, id
         FROM flight_fares WHERE flight_id = ?1 ORDER BY checked_at, depart_date",
    )?;
    stmt.query_map([flight_id], |r| {
        let price: Option<i64> = r.get(4)?;
        Ok(Row {
            id: r.get(11)?,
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
    .collect()
}

/// Adds the checks: the last one as `days`, every one as a `history` point (the price `pick_day` chooses).
fn fill(c: &Connection, mut view: FlightView, now: i64) -> rusqlite::Result<FlightView> {
    let rows = rows(c, &view.id)?;
    // ponytail: every check is read to draw the history; keep the last N checks if a watch runs for years.
    for check in rows.chunk_by(|a, b| a.checked_at == b.checked_at) {
        view.history.push(FlightPricePoint {
            at: iso_utc(check[0].checked_at),
            price: chosen(check, view.target_date.as_deref())
                .and_then(|i| check[i].fare.as_ref().map(|f| f.price)),
        });
    }
    let Some(last) = rows.chunk_by(|a, b| a.checked_at == b.checked_at).last() else {
        return Ok(view);
    };
    let checked_at = last[0].checked_at;
    let chosen = chosen(last, view.target_date.as_deref()).map(|i| &last[i]);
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
        .map(|r| {
            Ok(FlightDayView {
                options: options(c, &r.id)?,
                ..day_view(r)
            })
        })
        .collect::<rusqlite::Result<_>>()?;
    Ok(view)
}
