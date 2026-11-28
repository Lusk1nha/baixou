//! The unit of work: one `BEGIN IMMEDIATE … COMMIT` exposing the item repository and what is written with it.

use std::sync::MutexGuard;

use kernel::{DAY_MS, Money, new_id};
use rusqlite::{Connection, OptionalExtension, params};
use watch::{
    AlertKind, AlertNotice, AlertRule, Bought, Candidate, CheckRecord, DueOffer, FlightDayResult,
    FlightStatus, FlightVerdict, FlightWatch, HostProfile, ItemStatus, Match, NewAlert, NewFlight,
    Offer, OfferStatus, Opinion, OpinionVerdict, OutcomeKind, Policy, PriceAt, PriceWindow,
    ProductIdentity, ProductLink, Result, Storage, UnitOfWork, WatchError, WatchItem, choose_day,
};

use crate::database::{Database, storage};

/// How far back the goals look (the longest `DropPercent` window the UI offers, with room).
const WINDOW_DAYS: i64 = 90;

impl Storage for Database {
    fn begin(&self) -> Result<Box<dyn UnitOfWork + '_>> {
        let conn = self.lock();
        conn.execute_batch("BEGIN IMMEDIATE").map_err(storage)?;
        Ok(Box::new(Uow { conn, done: false }))
    }
}

struct Uow<'a> {
    conn: MutexGuard<'a, Connection>,
    done: bool,
}

impl Drop for Uow<'_> {
    fn drop(&mut self) {
        if !self.done {
            // Best effort: a failed rollback leaves SQLite to roll back when the connection closes.
            let _ = self.conn.execute_batch("ROLLBACK");
        }
    }
}

fn corrupt(what: &str) -> WatchError {
    WatchError::Storage(format!("unreadable {what} in the database"))
}

impl UnitOfWork for Uow<'_> {
    fn item(&mut self, id: &str) -> Result<Option<WatchItem>> {
        let row = self
            .conn
            .query_row(
                "SELECT name, spec, status, price_paid_minor, price_paid_currency, bought_at, image_url, created_at
                 FROM watch_items WHERE id = ?1",
                [id],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                        r.get::<_, Option<i64>>(3)?,
                        r.get::<_, Option<String>>(4)?,
                        r.get::<_, Option<i64>>(5)?,
                        r.get::<_, Option<String>>(6)?,
                        r.get::<_, i64>(7)?,
                    ))
                },
            )
            .optional()
            .map_err(storage)?;
        let Some((name, spec, status, paid, paid_currency, bought_at, image_url, created_at)) = row
        else {
            return Ok(None);
        };
        let identity: ProductIdentity =
            serde_json::from_str(&spec).map_err(|_| corrupt("item spec"))?;
        let status = ItemStatus::parse(&status).ok_or_else(|| corrupt("item status"))?;
        let bought = match (paid, paid_currency, bought_at) {
            (Some(minor), Some(currency), Some(at)) => Some(Bought {
                price_paid: Money::new(minor, currency),
                at,
            }),
            _ => None,
        };
        Ok(Some(WatchItem {
            id: id.to_owned(),
            name,
            identity,
            status,
            offers: self.offers(id)?,
            rules: self.rules(id)?,
            bought,
            image_url,
            created_at,
        }))
    }

    fn price_window(&mut self, item_id: &str, now: i64) -> Result<PriceWindow> {
        let lowest_ever = self
            .conn
            .query_row(
                "SELECT MIN(price_minor) FROM observations WHERE item_id = ?1 AND offer_id NOT IN (SELECT id FROM offers WHERE status = 'dropped')",
                [item_id],
                |r| r.get(0),
            )
            .map_err(storage)?;
        let mut stmt = self
            .conn
            .prepare_cached(
                "SELECT observed_at / ?3 AS day, MIN(price_minor) FROM observations
                 WHERE item_id = ?1 AND offer_id NOT IN (SELECT id FROM offers WHERE status = 'dropped') AND observed_at >= ?2 GROUP BY day ORDER BY day",
            )
            .map_err(storage)?;
        let daily_best = stmt
            .query_map(params![item_id, now - WINDOW_DAYS * DAY_MS, DAY_MS], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .and_then(Iterator::collect)
            .map_err(storage)?;
        let last_new_low = self
            .conn
            .query_row(
                "SELECT price_minor FROM alerts WHERE item_id = ?1 AND kind = 'new_low' AND offer_id NOT IN (SELECT id FROM offers WHERE status = 'dropped')
                 ORDER BY created_at DESC LIMIT 1",
                [item_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(storage)?
            .flatten();
        Ok(PriceWindow {
            lowest_ever,
            daily_best,
            last_new_low,
        })
    }

    fn save_item(&mut self, item: &WatchItem) -> Result<()> {
        let spec = serde_json::to_string(&item.identity).map_err(storage)?;
        let bought = item.bought.as_ref();
        self.conn
            .execute(
                "INSERT INTO watch_items (id, kind, name, spec, status, price_paid_minor, price_paid_currency, bought_at,
                                          image_url, created_at)
                 VALUES (?1, 'product', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
                 ON CONFLICT (id) DO UPDATE SET name = ?2, spec = ?3, status = ?4, price_paid_minor = ?5,
                   price_paid_currency = ?6, bought_at = ?7, image_url = ?8",
                params![
                    item.id,
                    item.name,
                    spec,
                    item.status.as_str(),
                    bought.map(|b| b.price_paid.minor),
                    bought.map(|b| b.price_paid.currency.as_str()),
                    bought.map(|b| b.at),
                    item.image_url,
                    item.created_at
                ],
            )
            .map_err(storage)?;
        for o in &item.offers {
            self.conn
                .execute(
                    "INSERT INTO offers (id, item_id, url, host, title, seller, status, interval_minutes, next_check_at,
                                         consecutive_failures, suspect_minor, created_at, store, manual)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
                     ON CONFLICT (id) DO UPDATE SET title = ?5, seller = ?6, status = ?7, interval_minutes = ?8,
                       next_check_at = ?9, consecutive_failures = ?10, suspect_minor = ?11, store = ?13",
                    params![
                        o.id,
                        item.id,
                        o.url,
                        o.host,
                        o.title,
                        o.seller,
                        o.status.as_str(),
                        o.interval_minutes,
                        o.next_check_at,
                        o.consecutive_failures,
                        o.suspect_minor,
                        o.created_at,
                        o.store,
                        o.manual
                    ],
                )
                .map_err(storage)?;
        }
        // Goals are configuration, not history: replacing them deletes nothing the user would miss.
        self.conn
            .execute("DELETE FROM alert_rules WHERE item_id = ?1", [&item.id])
            .map_err(storage)?;
        for (position, rule) in item.rules.iter().enumerate() {
            let json = serde_json::to_string(&rule.policy).map_err(storage)?;
            self.conn
                .execute(
                    "INSERT INTO alert_rules (id, item_id, position, rule, enabled, armed) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![rule.id, item.id, i64::try_from(position).unwrap_or(i64::MAX), json, rule.enabled, rule.armed],
                )
                .map_err(storage)?;
        }
        Ok(())
    }

    fn insert_check(&mut self, c: &CheckRecord) -> Result<()> {
        let source = if c.manual { "manual" } else { "store" };
        self.conn
            .execute(
                "INSERT INTO checks (id, item_id, offer_id, outcome, source, rung, duration_ms, checked_at)
                 VALUES (?1, ?2, ?3, ?4, ?8, ?5, ?6, ?7)",
                params![c.id, c.item_id, c.offer_id, c.kind.as_str(), c.rung, c.duration_ms, c.checked_at, source],
            )
            .map_err(storage)?;
        if let Some((price, list)) = &c.observation {
            self.conn
                .execute(
                    "INSERT INTO observations (id, item_id, offer_id, price_minor, list_minor, currency, source, observed_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?8, ?7)",
                    params![
                        new_id(),
                        c.item_id,
                        c.offer_id,
                        price.minor,
                        list.as_ref().map(|l| l.minor),
                        price.currency,
                        c.checked_at,
                        source
                    ],
                )
                .map_err(storage)?;
        }
        Ok(())
    }

    fn insert_alert(&mut self, item_id: &str, a: &NewAlert, now: i64) -> Result<()> {
        self.conn
            .execute(
                "INSERT INTO alerts (id, item_id, rule_id, offer_id, kind, price_minor, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    new_id(),
                    item_id,
                    a.rule_id,
                    a.offer_id,
                    a.kind.as_str(),
                    a.price_minor,
                    now
                ],
            )
            .map(drop)
            .map_err(storage)
    }

    fn host_profile(&mut self, host: &str) -> Result<Option<HostProfile>> {
        self.conn
            .query_row(
                "SELECT rung, blocked_streak, cooldown_until FROM host_profiles WHERE host = ?1",
                [host],
                |r| {
                    Ok(HostProfile {
                        host: host.to_owned(),
                        rung: r.get(0)?,
                        blocked_streak: r.get(1)?,
                        cooldown_until: r.get(2)?,
                    })
                },
            )
            .optional()
            .map_err(storage)
    }

    fn save_host_profile(&mut self, p: &HostProfile) -> Result<()> {
        self.conn
            .execute(
                "INSERT INTO host_profiles (host, rung, blocked_streak, cooldown_until, updated_at)
                 VALUES (?1, ?2, ?3, ?4, strftime('%s', 'now') * 1000)
                 ON CONFLICT (host) DO UPDATE SET rung = ?2, blocked_streak = ?3, cooldown_until = ?4,
                   updated_at = strftime('%s', 'now') * 1000",
                params![p.host, p.rung, p.blocked_streak, p.cooldown_until],
            )
            .map(drop)
            .map_err(storage)
    }

    fn mark_alerts_seen(&mut self, now: i64) -> Result<()> {
        for table in ["alerts", "flight_alerts"] {
            self.conn
                .execute(
                    &format!("UPDATE {table} SET seen_at = ?1 WHERE seen_at IS NULL"),
                    [now],
                )
                .map_err(storage)?;
        }
        Ok(())
    }

    fn offer_hosts(&mut self) -> Result<Vec<String>> {
        let mut stmt = self
            .conn
            .prepare_cached(
                "SELECT DISTINCT o.host FROM offers o JOIN watch_items i ON i.id = o.item_id
                 WHERE i.status = 'active' AND o.status != 'dropped' AND o.manual = 0 ORDER BY o.host",
            )
            .map_err(storage)?;
        stmt.query_map([], |r| r.get(0))
            .and_then(Iterator::collect)
            .map_err(storage)
    }

    fn due_offers(&mut self, now: i64) -> Result<Vec<DueOffer>> {
        let mut stmt = self
            .conn
            .prepare_cached(
                "SELECT o.item_id, o.id, o.url, o.host FROM offers o JOIN watch_items i ON i.id = o.item_id
                 WHERE i.status = 'active' AND o.status != 'dropped' AND o.manual = 0 AND o.next_check_at <= ?1
                 ORDER BY o.next_check_at, o.rowid",
            )
            .map_err(storage)?;
        stmt.query_map([now], |r| {
            Ok(DueOffer {
                item_id: r.get(0)?,
                offer_id: r.get(1)?,
                link: ProductLink {
                    url: r.get(2)?,
                    host: r.get(3)?,
                },
            })
        })
        .and_then(Iterator::collect)
        .map_err(storage)
    }

    fn pending_alerts(&mut self, channel: &str, since: i64) -> Result<Vec<AlertNotice>> {
        let mut stmt = self
            .conn
            .prepare_cached(
                "SELECT * FROM (
                   SELECT a.id, a.item_id, i.name, COALESCE(NULLIF(o.store, ''), o.host, ''), a.kind, a.price_minor,
                          (SELECT price_minor FROM observations WHERE item_id = a.item_id AND observed_at < a.created_at
                           ORDER BY observed_at DESC, rowid DESC LIMIT 1),
                          a.created_at, COALESCE(o.url, ''), a.rowid
                   FROM alerts a JOIN watch_items i ON i.id = a.item_id LEFT JOIN offers o ON o.id = a.offer_id
                   WHERE a.created_at >= ?2 AND json_extract(a.delivered, '$.' || ?1) IS NULL
                   UNION ALL
                   SELECT a.id, a.flight_id, f.origin || ' → ' || f.destination, '', a.kind, a.price_minor,
                          a.previous_minor, a.created_at, '', a.rowid
                   FROM flight_alerts a JOIN flight_watches f ON f.id = a.flight_id
                   WHERE a.created_at >= ?2 AND json_extract(a.delivered, '$.' || ?1) IS NULL
                 ) ORDER BY 8, 10",
            )
            .map_err(storage)?;
        stmt.query_map(params![channel, since], |r| {
            let kind: String = r.get(4)?;
            Ok(AlertNotice {
                alert_id: r.get(0)?,
                item_id: r.get(1)?,
                item_name: r.get(2)?,
                store: r.get(3)?,
                kind: AlertKind::parse(&kind).ok_or(rusqlite::Error::InvalidQuery)?,
                price_minor: r.get(5)?,
                previous_minor: r.get(6)?,
                created_at: r.get(7)?,
                url: r.get(8)?,
            })
        })
        .and_then(Iterator::collect)
        .map_err(storage)
    }

    fn mark_delivered(&mut self, alert_id: &str, channel: &str, at: i64) -> Result<()> {
        // The id is in one of the two outboxes; updating both is simpler than asking which.
        for table in ["alerts", "flight_alerts"] {
            self.conn
                .execute(
                    &format!(
                        "UPDATE {table} SET delivered = json_set(delivered, '$.' || ?2, ?3) WHERE id = ?1"
                    ),
                    params![alert_id, channel, at],
                )
                .map_err(storage)?;
        }
        Ok(())
    }

    fn save_candidates(
        &mut self,
        item_id: &str,
        found: &[(Candidate, Match)],
        now: i64,
    ) -> Result<()> {
        let mut stmt = self
            .conn
            .prepare_cached(
                "INSERT INTO candidates (id, item_id, url, host, store, title, price_minor, seller, match, reasons,
                                         status, found_at, opinion, opinion_reason)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'pending', ?11, ?12, ?13)
                 ON CONFLICT (item_id, url) DO UPDATE SET title = ?6, price_minor = ?7, seller = ?8, match = ?9,
                   reasons = ?10, found_at = ?11, opinion = COALESCE(?12, opinion),
                   opinion_reason = COALESCE(?13, opinion_reason)
                 WHERE status = 'pending'",
            )
            .map_err(storage)?;
        for (c, m) in found {
            let reasons = serde_json::to_string(&m.reasons).map_err(storage)?;
            stmt.execute(params![
                new_id(),
                item_id,
                c.url,
                c.host,
                c.store,
                c.title,
                c.price_minor,
                c.seller,
                m.verdict.as_str(),
                reasons,
                now,
                m.opinion.as_ref().map(|o| o.verdict.as_str()),
                m.opinion.as_ref().map(|o| o.reason.as_str()),
            ])
            .map_err(storage)?;
        }
        Ok(())
    }

    fn candidate_opinions(&mut self, item_id: &str) -> Result<Vec<(String, Opinion)>> {
        let mut stmt = self
            .conn
            .prepare_cached(
                "SELECT url, opinion, opinion_reason FROM candidates
                 WHERE item_id = ?1 AND opinion IS NOT NULL AND opinion_reason IS NOT NULL",
            )
            .map_err(storage)?;
        let rows = stmt
            .query_map([item_id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })
            .map_err(storage)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(storage)?;
        Ok(rows
            .into_iter()
            .filter_map(|(url, verdict, reason)| {
                Some((
                    url,
                    Opinion {
                        verdict: OpinionVerdict::parse(&verdict)?,
                        reason,
                    },
                ))
            })
            .collect())
    }

    fn candidate_url(&mut self, item_id: &str, candidate_id: &str) -> Result<Option<String>> {
        self.conn
            .query_row(
                "SELECT url FROM candidates WHERE id = ?1 AND item_id = ?2 AND status = 'pending'",
                params![candidate_id, item_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(storage)
    }

    fn set_candidate_status(
        &mut self,
        item_id: &str,
        candidate_id: &str,
        status: &str,
    ) -> Result<()> {
        self.conn
            .execute(
                "UPDATE candidates SET status = ?3 WHERE id = ?1 AND item_id = ?2",
                params![candidate_id, item_id, status],
            )
            .map(drop)
            .map_err(storage)
    }

    fn mark_offer_found(&mut self, offer_id: &str) -> Result<()> {
        self.conn
            .execute(
                "UPDATE offers SET origin = 'found' WHERE id = ?1",
                [offer_id],
            )
            .map(drop)
            .map_err(storage)
    }

    fn mark_searched(&mut self, item_id: &str, now: i64) -> Result<()> {
        self.conn
            .execute(
                "UPDATE watch_items SET searched_at = ?2 WHERE id = ?1",
                params![item_id, now],
            )
            .map(drop)
            .map_err(storage)
    }

    fn due_search(&mut self, before: i64) -> Result<Option<String>> {
        self.conn
            .query_row(
                "SELECT id FROM watch_items WHERE status = 'active' AND COALESCE(searched_at, created_at) < ?1
                 ORDER BY COALESCE(searched_at, created_at), created_at LIMIT 1",
                [before],
                |r| r.get(0),
            )
            .optional()
            .map_err(storage)
    }

    fn flight(&mut self, id: &str) -> Result<Option<FlightWatch>> {
        self.conn
            .query_row(
                "SELECT origin, destination, window_start, window_end, trip_days, depart_after, passengers, status,
                        created_at, next_check_at, target_date
                 FROM flight_watches WHERE id = ?1",
                [id],
                |r| {
                    Ok(FlightWatch {
                        id: id.to_owned(),
                        route: NewFlight {
                            origin: r.get(0)?,
                            destination: r.get(1)?,
                            window_start: r.get(2)?,
                            window_end: r.get(3)?,
                            trip_days: r.get(4)?,
                            target_date: r.get(10)?,
                            depart_after: r.get(5)?,
                            passengers: r.get(6)?,
                        },
                        status: FlightStatus::parse(&r.get::<_, String>(7)?),
                        created_at: r.get(8)?,
                        next_check_at: r.get(9)?,
                    })
                },
            )
            .optional()
            .map_err(storage)
    }

    fn save_flight(&mut self, f: &FlightWatch) -> Result<()> {
        self.conn
            .execute(
                "INSERT INTO flight_watches (id, origin, destination, window_start, window_end, trip_days,
                                             depart_after, passengers, status, created_at, next_check_at,
                                             target_date)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
                 ON CONFLICT (id) DO UPDATE SET status = ?9, next_check_at = ?11",
                params![
                    f.id,
                    f.route.origin,
                    f.route.destination,
                    f.route.window_start,
                    f.route.window_end,
                    f.route.trip_days,
                    f.route.depart_after,
                    f.route.passengers,
                    f.status.as_str(),
                    f.created_at,
                    f.next_check_at,
                    f.route.target_date
                ],
            )
            .map(drop)
            .map_err(storage)
    }

    fn insert_flight_results(
        &mut self,
        flight_id: &str,
        checked_at: i64,
        days: &[FlightDayResult],
    ) -> Result<()> {
        let mut stmt = self
            .conn
            .prepare_cached(
                "INSERT INTO flight_fares (id, flight_id, checked_at, depart_date, return_date, outcome, price_minor,
                                           airline, stops, departs, arrives, verdict, verdict_minor)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            )
            .map_err(storage)?;
        let mut option = self
            .conn
            .prepare_cached(
                "INSERT INTO flight_options (fare_id, price_minor, airline, stops, departs, arrives)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            )
            .map_err(storage)?;
        for d in days {
            let fare = d.fare.as_ref();
            let fare_id = new_id();
            stmt.execute(params![
                fare_id,
                flight_id,
                checked_at,
                d.query.depart_date,
                d.query.return_date,
                d.outcome,
                fare.map(|f| f.price_minor),
                fare.map(|f| f.airline.as_str()),
                fare.map(|f| f.stops),
                fare.map(|f| f.departs.as_str()),
                fare.map(|f| f.arrives.as_str()),
                d.verdict.map(FlightVerdict::as_str),
                match d.verdict {
                    Some(FlightVerdict::Low(amount)) => amount,
                    _ => None,
                },
            ])
            .map_err(storage)?;
            for f in &d.listed {
                option
                    .execute(params![
                        fare_id,
                        f.price_minor,
                        f.airline,
                        f.stops,
                        f.departs,
                        f.arrives
                    ])
                    .map_err(storage)?;
            }
        }
        Ok(())
    }

    fn flight_last_verdict(&mut self, flight_id: &str) -> Result<Option<String>> {
        let target: Option<String> = self
            .conn
            .query_row(
                "SELECT target_date FROM flight_watches WHERE id = ?1",
                [flight_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(storage)?
            .flatten();
        let mut stmt = self
            .conn
            .prepare_cached(
                "SELECT price_minor, verdict, depart_date FROM flight_fares
                 WHERE flight_id = ?1 AND checked_at = (SELECT MAX(checked_at) FROM flight_fares WHERE flight_id = ?1)
                 ORDER BY depart_date",
            )
            .map_err(storage)?;
        let rows = stmt
            .query_map([flight_id], |r| {
                Ok((
                    r.get::<_, Option<i64>>(0)?,
                    r.get::<_, Option<String>>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })
            .map_err(storage)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(storage)?;
        let prices: Vec<Option<i64>> = rows.iter().map(|(p, _, _)| *p).collect();
        let dates: Vec<&str> = rows.iter().map(|(_, _, d)| d.as_str()).collect();
        Ok(choose_day(&dates, &prices, target.as_deref()).and_then(|i| rows[i].1.clone()))
    }

    fn flight_picks(&mut self, flight_id: &str) -> Result<Vec<i64>> {
        let target: Option<String> = self
            .conn
            .query_row(
                "SELECT target_date FROM flight_watches WHERE id = ?1",
                [flight_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(storage)?
            .flatten();
        let mut stmt = self
            .conn
            .prepare_cached(
                "SELECT checked_at, price_minor, depart_date FROM flight_fares WHERE flight_id = ?1 ORDER BY checked_at, depart_date",
            )
            .map_err(storage)?;
        let rows = stmt
            .query_map([flight_id], |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, Option<i64>>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })
            .map_err(storage)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(storage)?;
        Ok(rows
            .chunk_by(|a, b| a.0 == b.0)
            .filter_map(|check| {
                let prices: Vec<Option<i64>> = check.iter().map(|(_, p, _)| *p).collect();
                let dates: Vec<&str> = check.iter().map(|(_, _, d)| d.as_str()).collect();
                choose_day(&dates, &prices, target.as_deref()).and_then(|i| prices[i])
            })
            .collect())
    }

    fn insert_flight_alert(
        &mut self,
        flight_id: &str,
        kind: AlertKind,
        price_minor: i64,
        previous_minor: i64,
        now: i64,
    ) -> Result<()> {
        self.conn
            .execute(
                "INSERT INTO flight_alerts (id, flight_id, kind, price_minor, previous_minor, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![new_id(), flight_id, kind.as_str(), price_minor, previous_minor, now],
            )
            .map(drop)
            .map_err(storage)
    }

    fn due_flight(&mut self, now: i64) -> Result<Option<String>> {
        self.conn
            .query_row(
                "SELECT id FROM flight_watches WHERE status = 'active' AND next_check_at <= ?1
                 ORDER BY next_check_at LIMIT 1",
                [now],
                |r| r.get(0),
            )
            .optional()
            .map_err(storage)
    }

    fn set_interval_all(&mut self, minutes: i64) -> Result<()> {
        self.conn
            .execute(
                "UPDATE offers SET interval_minutes = ?1 WHERE status != 'dropped'",
                [minutes],
            )
            .map(drop)
            .map_err(storage)
    }

    fn commit(mut self: Box<Self>) -> Result<()> {
        self.conn.execute_batch("COMMIT").map_err(storage)?;
        self.done = true;
        Ok(())
    }
}

impl Uow<'_> {
    fn offers(&self, item_id: &str) -> Result<Vec<Offer>> {
        let mut stmt = self
            .conn
            .prepare_cached(
                "SELECT o.id, o.url, o.host, o.store, o.title, o.seller, o.status, o.interval_minutes,
                        o.next_check_at, o.consecutive_failures, o.suspect_minor, o.created_at,
                        ob.price_minor, ob.currency, ob.observed_at,
                        (SELECT outcome FROM checks WHERE offer_id = o.id ORDER BY checked_at DESC, rowid DESC LIMIT 1),
                        o.manual
                 FROM offers o
                 LEFT JOIN observations ob ON ob.rowid = (SELECT rowid FROM observations WHERE offer_id = o.id
                                                          ORDER BY observed_at DESC, rowid DESC LIMIT 1)
                 WHERE o.item_id = ?1 ORDER BY o.created_at, o.rowid",
            )
            .map_err(storage)?;
        stmt.query_map([item_id], |r| {
            let status: String = r.get(6)?;
            let last_read = match (
                r.get::<_, Option<i64>>(12)?,
                r.get::<_, Option<String>>(13)?,
                r.get::<_, Option<i64>>(14)?,
            ) {
                (Some(minor), Some(currency), Some(at)) => Some(PriceAt {
                    price: Money::new(minor, currency),
                    at,
                }),
                _ => None,
            };
            let outcome: Option<String> = r.get(15)?;
            Ok(Offer {
                id: r.get(0)?,
                url: r.get(1)?,
                host: r.get(2)?,
                store: r.get(3)?,
                title: r.get(4)?,
                seller: r.get(5)?,
                status: OfferStatus::parse(&status).ok_or(rusqlite::Error::InvalidQuery)?,
                interval_minutes: r.get(7)?,
                next_check_at: r.get(8)?,
                consecutive_failures: r.get(9)?,
                suspect_minor: r.get(10)?,
                created_at: r.get(11)?,
                manual: r.get(16)?,
                last_read,
                last_outcome: outcome.as_deref().and_then(OutcomeKind::parse),
            })
        })
        .and_then(Iterator::collect)
        .map_err(storage)
    }

    fn rules(&self, item_id: &str) -> Result<Vec<AlertRule>> {
        let mut stmt = self
            .conn
            .prepare_cached("SELECT id, rule, enabled, armed FROM alert_rules WHERE item_id = ?1 ORDER BY position")
            .map_err(storage)?;
        let rows = stmt
            .query_map([item_id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get(2)?,
                    r.get(3)?,
                ))
            })
            .and_then(Iterator::collect::<rusqlite::Result<Vec<_>>>)
            .map_err(storage)?;
        rows.into_iter()
            .map(|(id, json, enabled, armed)| {
                let policy: Policy =
                    serde_json::from_str(&json).map_err(|_| corrupt("alert rule"))?;
                Ok(AlertRule {
                    id,
                    enabled,
                    policy,
                    armed,
                })
            })
            .collect()
    }
}
