//! Read side: one query per screen, returning the DTO the screen needs (docs/ARCHITECTURE.md, "Read side").
//! Field names follow the frontend contract (`apps/desktop/src/shared/gateway/types.ts`).

use std::collections::HashMap;

use kernel::{DAY_MS, iso_utc};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use watch::{AlertRule, Health, OutcomeKind, Policy, Result, is_fresh, item_health, offer_health};

use crate::Database;

/// One price reading, for the spreadsheet export.
#[derive(Debug, Clone)]
pub struct HistoryRow {
    /// Item name.
    pub name: String,
    /// Host of the store it was read at.
    pub host: String,
    /// When (unix ms, UTC).
    pub observed_at: i64,
    /// Price in minor units.
    pub price_minor: i64,
    /// The crossed-out "list" price, when the page showed one.
    pub list_minor: Option<i64>,
    /// ISO currency code.
    pub currency: String,
}

/// A watchlist row.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemSummary {
    /// Item id.
    pub id: String,
    /// Name.
    pub name: String,
    /// Host of the offer shown (the best one).
    pub host: String,
    /// Its store's display name.
    pub store: String,
    /// Its link.
    pub url: String,
    /// `active | paused | broken | archived | bought` (`broken` when every offer is).
    pub status: &'static str,
    /// Derived health.
    pub health: &'static str,
    /// Best fresh price, or the last one seen when nothing is fresh.
    pub price: Option<i64>,
    /// The good price before the last one.
    pub previous_price: Option<i64>,
    /// Last price at least 7 days old.
    pub week_ago_price: Option<i64>,
    /// Lowest price ever.
    pub lowest_price: Option<i64>,
    /// Target of the first enabled `below_target` goal.
    pub target: Option<i64>,
    /// Daily lowest price, last 30 days, oldest first.
    pub sparkline: Vec<Option<i64>>,
    /// Last good read.
    pub last_seen_at: Option<String>,
    /// Last check.
    pub last_checked_at: Option<String>,
    /// Stores watched for this item ("em 3 lojas").
    pub offer_count: usize,
    /// A picture is cached (the shell serves it at `baixou-image://localhost/<id>`).
    pub has_image: bool,
}

/// One store of the item page (dropped ones are not shown).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfferView {
    /// Offer id.
    pub id: String,
    /// Store display name.
    pub store: String,
    /// Host.
    pub host: String,
    /// Link.
    pub url: String,
    /// `active | broken`.
    pub status: String,
    /// Derived health of this offer.
    pub health: &'static str,
    /// Last price read.
    pub price: Option<i64>,
    /// Last good read.
    pub last_seen_at: Option<String>,
    /// Holds the item's best price.
    pub best: bool,
    /// Every read of this store, oldest first.
    pub history: Vec<PricePoint>,
    /// The price is typed by the user, not read from the store.
    pub manual: bool,
    /// Shipping the person typed for this store (0 is free), `None` when not informed.
    pub shipping: Option<i64>,
}

/// A search result waiting for the user's verdict (Phase 6 review card).
#[derive(Debug, Clone, Serialize)]
pub struct CandidateView {
    /// Candidate id.
    pub id: String,
    /// Store display name.
    pub store: String,
    /// Link.
    pub url: String,
    /// The store's title.
    pub title: String,
    /// Price in the results.
    pub price: Option<i64>,
    /// Marketplace seller.
    pub seller: Option<String>,
    /// `same | probable | different`.
    #[serde(rename = "match")]
    pub verdict: String,
    /// Reason codes.
    pub reasons: Vec<String>,
    /// The AI judge's opinion, on a probable one.
    pub opinion: Option<OpinionView>,
    /// What the person decided before about this store's probable results, on every item.
    #[serde(rename = "hostRecord")]
    pub host_record: HostRecord,
}

/// The person's past verdicts on one store's probable results: the only candidates they have to judge themselves.
#[derive(Debug, Clone, Serialize)]
pub struct HostRecord {
    /// Probable results they accepted.
    pub accepted: i64,
    /// Probable results they discarded.
    pub rejected: i64,
}

/// What the AI judge said about a candidate.
#[derive(Debug, Clone, Serialize)]
pub struct OpinionView {
    /// `same | variant | different`.
    pub verdict: String,
    /// One line in pt-BR.
    pub reason: String,
}

/// A point of the price chart.
#[derive(Debug, Clone, Serialize)]
pub struct PricePoint {
    /// ISO time.
    pub at: String,
    /// Minor units.
    pub price: Option<i64>,
}

/// A slot of the health strip.
#[derive(Debug, Clone, Serialize)]
pub struct CheckEntry {
    /// ISO time.
    pub at: String,
    /// Outcome string.
    pub outcome: &'static str,
}

/// The item page.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemDetail {
    /// The row fields.
    #[serde(flatten)]
    pub summary: ItemSummary,
    /// ISO time.
    pub created_at: String,
    /// Every read, oldest first.
    pub history: Vec<PricePoint>,
    /// Last 30 checks, oldest first.
    pub checks: Vec<CheckEntry>,
    /// Goals.
    pub rules: Vec<AlertRule>,
    /// Stores, in the order they were added.
    pub offers: Vec<OfferView>,
    /// Pending search results: proven first, then probable, then discarded.
    pub candidates: Vec<CandidateView>,
    /// Last search in other stores.
    pub searched_at: Option<String>,
}

/// An entry of the alerts feed.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AlertView {
    /// Alert id.
    pub id: String,
    /// Item.
    pub item_id: String,
    /// Item name.
    pub item_name: String,
    /// Store of the offer that fired it.
    pub store: String,
    /// Kind.
    pub kind: String,
    /// Price when it fired.
    pub price: Option<i64>,
    /// Price read just before.
    pub previous_price: Option<i64>,
    /// ISO time.
    pub created_at: String,
    /// Opened in the alerts screen.
    pub seen: bool,
    /// `item` or `flight`: what `item_id` names, so the feed links to the right screen.
    pub subject: &'static str,
}

/// A store in Settings → Lojas.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreView {
    /// Host.
    pub host: String,
    /// Display name.
    pub store: String,
    /// Items with a live offer there.
    pub items: i64,
    /// Share of good checks (read or out of stock) over 7 days.
    pub success_rate: f64,
    /// Rung in use.
    pub rung: u8,
    /// `ok | blocked | paused`.
    pub state: &'static str,
}

/// Settings → Diagnóstico.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Diagnostics {
    /// Connectivity (the probe arrives with the scheduler).
    pub online: bool,
    /// Last check.
    pub last_run_at: Option<String>,
    /// Earliest due check.
    pub next_run_at: Option<String>,
    /// Alerts not delivered yet.
    pub pending_alerts: i64,
    /// Database file size.
    pub database_bytes: u64,
    /// Cached product pictures and the bytes they take (a part of the database).
    pub image_count: i64,
    pub image_bytes: i64,
}

#[derive(Clone)]
struct OfferRow {
    id: String,
    url: String,
    host: String,
    store: String,
    status: String,
    interval: i64,
    last_price: Option<i64>,
    last_read_at: Option<i64>,
    last_outcome: Option<OutcomeKind>,
    last_checked_at: Option<i64>,
    manual: bool,
    shipping: Option<i64>,
}

impl Database {
    /// When the next product check is due (the earliest of the active items' offers), `None` when nothing is watched.
    ///
    /// # Errors
    /// `Storage`.
    pub fn next_check_at(&self) -> Result<Option<i64>> {
        self.read(|c| {
            c.query_row(
                "SELECT MIN(o.next_check_at) FROM offers o JOIN watch_items i ON i.id = o.item_id
                 WHERE i.status = 'active' AND o.status != 'dropped' AND o.manual = 0",
                [],
                |r| r.get(0),
            )
        })
    }

    /// Every price reading of every product, by name then time (the spreadsheet export).
    ///
    /// # Errors
    /// `Storage`.
    pub fn history_rows(&self) -> Result<Vec<HistoryRow>> {
        self.read(|c| {
            c.prepare(
                "SELECT i.name, o.host, ob.observed_at, ob.price_minor, ob.list_minor, ob.currency
                 FROM observations ob
                 JOIN watch_items i ON i.id = ob.item_id
                 JOIN offers o ON o.id = ob.offer_id
                 WHERE i.kind = 'product'
                 ORDER BY i.name, ob.observed_at",
            )?
            .query_map([], |r| {
                Ok(HistoryRow {
                    name: r.get(0)?,
                    host: r.get(1)?,
                    observed_at: r.get(2)?,
                    price_minor: r.get(3)?,
                    list_minor: r.get(4)?,
                    currency: r.get(5)?,
                })
            })?
            .collect()
        })
    }

    /// The watchlist: active and paused items, newest first.
    ///
    /// # Errors
    /// `Storage`.
    pub fn watchlist(&self, now: i64) -> Result<Vec<ItemSummary>> {
        self.read(|c| {
            let mut stmt = c.prepare_cached(
                "SELECT id FROM watch_items WHERE status IN ('active', 'paused') ORDER BY created_at DESC, rowid DESC",
            )?;
            let ids: Vec<String> = stmt.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
            // ponytail: a few small queries per item; fine for a personal list, one SQL round trip if 200 items get slow.
            ids.iter().filter_map(|id| summary(c, id, now).transpose()).collect()
        })
    }

    /// The item page, `None` for an unknown id.
    ///
    /// # Errors
    /// `Storage`.
    pub fn item_detail(&self, id: &str, now: i64) -> Result<Option<ItemDetail>> {
        self.read(|c| {
            let Some((summary, rows)) = summary_and_offers(c, id, now)? else { return Ok(None) };
            let created_at: i64 = c.query_row("SELECT created_at FROM watch_items WHERE id = ?1", [id], |r| r.get(0))?;
            let mut stmt = c.prepare_cached(
                "SELECT ob.offer_id, ob.observed_at, ob.price_minor, o.interval_minutes
                 FROM observations ob JOIN offers o ON o.id = ob.offer_id
                 WHERE ob.item_id = ?1 AND o.status != 'dropped' AND ob.observed_at >= ?2 ORDER BY ob.observed_at, ob.rowid",
            )?;
            let reads: Vec<(String, i64, i64, i64)> = stmt
                .query_map(params![id, now - 365 * DAY_MS], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
                .collect::<rusqlite::Result<_>>()?;
            let history = best_series(&reads);
            let best_url = (!summary.url.is_empty() && summary.health == Health::Healthy.as_str()).then_some(&summary.url);
            let offers = rows
                .iter()
                .map(|o| OfferView {
                    id: o.id.clone(),
                    store: o.store.clone(),
                    host: o.host.clone(),
                    url: o.url.clone(),
                    status: o.status.clone(),
                    health: offer_health(summary.status == "paused", o.last_outcome, o.last_read_at, o.interval, now)
                        .as_str(),
                    price: o.last_price,
                    last_seen_at: o.last_read_at.map(iso_utc),
                    manual: o.manual,
                    shipping: o.shipping,
                    best: rows.len() > 1 && best_url == Some(&o.url),
                    history: reads
                        .iter()
                        .filter(|r| r.0 == o.id)
                        .map(|r| PricePoint { at: iso_utc(r.1), price: Some(r.2) })
                        .collect(),
                })
                .collect();
            let mut stmt = c.prepare_cached(
                "SELECT checked_at, outcome FROM checks WHERE item_id = ?1 ORDER BY checked_at DESC, rowid DESC LIMIT 30",
            )?;
            let mut checks: Vec<CheckEntry> = stmt
                .query_map([id], |r| {
                    let outcome: String = r.get(1)?;
                    Ok(CheckEntry {
                        at: iso_utc(r.get(0)?),
                        outcome: OutcomeKind::parse(&outcome).map_or("network", OutcomeKind::as_str),
                    })
                })?
                .collect::<rusqlite::Result<_>>()?;
            checks.reverse();
            let mut stmt = c.prepare_cached(
                "SELECT id, store, url, title, price_minor, seller, match, reasons, opinion, opinion_reason,
                   (SELECT COUNT(*) FROM candidates d WHERE d.host = candidates.host AND d.match = 'probable' AND d.status = 'accepted'),
                   (SELECT COUNT(*) FROM candidates d WHERE d.host = candidates.host AND d.match = 'probable' AND d.status = 'rejected')
                 FROM candidates WHERE item_id = ?1 AND status = 'pending'
                 ORDER BY CASE match WHEN 'same' THEN 0 WHEN 'probable' THEN 1 ELSE 2 END,
                   CASE opinion WHEN 'same' THEN 0 WHEN 'variant' THEN 2 WHEN 'different' THEN 3 ELSE 1 END,
                   price_minor",
            )?;
            let candidates = stmt
                .query_map([id], |r| {
                    let reasons: String = r.get(7)?;
                    Ok(CandidateView {
                        id: r.get(0)?,
                        store: r.get(1)?,
                        url: r.get(2)?,
                        title: r.get(3)?,
                        price: r.get(4)?,
                        seller: r.get(5)?,
                        verdict: r.get(6)?,
                        reasons: serde_json::from_str(&reasons).unwrap_or_default(),
                        opinion: r
                            .get::<_, Option<String>>(8)?
                            .zip(r.get::<_, Option<String>>(9)?)
                            .map(|(verdict, reason)| OpinionView { verdict, reason }),
                        host_record: HostRecord {
                            accepted: r.get(10)?,
                            rejected: r.get(11)?,
                        },
                    })
                })?
                .collect::<rusqlite::Result<_>>()?;
            let searched_at: Option<i64> =
                c.query_row("SELECT searched_at FROM watch_items WHERE id = ?1", [id], |r| r.get(0))?;
            Ok(Some(ItemDetail {
                summary,
                candidates,
                searched_at: searched_at.map(iso_utc),
                created_at: iso_utc(created_at),
                history,
                checks,
                rules: rules(c, id)?,
                offers,
            }))
        })
    }

    /// The alerts feed, newest first.
    ///
    /// # Errors
    /// `Storage`.
    pub fn alerts_feed(&self) -> Result<Vec<AlertView>> {
        self.read(|c| {
            let mut stmt = c.prepare_cached(
                "SELECT * FROM (
                   SELECT a.id, a.item_id, i.name, COALESCE(NULLIF(o.store, ''), o.host, ''), a.kind, a.price_minor,
                          (SELECT price_minor FROM observations WHERE item_id = a.item_id AND observed_at < a.created_at
                           ORDER BY observed_at DESC, rowid DESC LIMIT 1),
                          a.created_at, a.seen_at IS NOT NULL, 0 AS flight, a.rowid
                   FROM alerts a JOIN watch_items i ON i.id = a.item_id LEFT JOIN offers o ON o.id = a.offer_id
                   UNION ALL
                   SELECT a.id, a.flight_id, f.origin || ' → ' || f.destination, '', a.kind, a.price_minor,
                          a.previous_minor, a.created_at, a.seen_at IS NOT NULL, 1, a.rowid
                   FROM flight_alerts a JOIN flight_watches f ON f.id = a.flight_id
                 ) ORDER BY 8 DESC, 11 DESC LIMIT 200",
            )?;
            stmt.query_map([], |r| {
                Ok(AlertView {
                    id: r.get(0)?,
                    item_id: r.get(1)?,
                    item_name: r.get(2)?,
                    store: r.get(3)?,
                    kind: r.get(4)?,
                    price: r.get(5)?,
                    previous_price: r.get(6)?,
                    created_at: iso_utc(r.get(7)?),
                    seen: r.get(8)?,
                    subject: if r.get::<_, bool>(9)? { "flight" } else { "item" },
                })
            })?
            .collect()
        })
    }

    /// Stores with live offers, with their rung, breaker and 7-day success rate.
    ///
    /// # Errors
    /// `Storage`.
    pub fn stores(&self, now: i64) -> Result<Vec<StoreView>> {
        self.read(|c| {
            let mut stmt = c.prepare_cached(
                "SELECT o.host, COUNT(DISTINCT o.item_id), COALESCE(h.rung, 1), h.cooldown_until,
                        (SELECT AVG(ch.outcome IN ('read', 'out_of_stock')) FROM checks ch JOIN offers x ON x.id = ch.offer_id
                         WHERE x.host = o.host AND ch.checked_at >= ?1),
                        (SELECT ch.outcome FROM checks ch JOIN offers x ON x.id = ch.offer_id
                         WHERE x.host = o.host ORDER BY ch.checked_at DESC, ch.rowid DESC LIMIT 1),
                        COALESCE(MAX(NULLIF(o.store, '')), o.host)
                 FROM offers o JOIN watch_items i ON i.id = o.item_id
                 LEFT JOIN host_profiles h ON h.host = o.host
                 WHERE o.status != 'dropped' AND o.manual = 0 AND i.status IN ('active', 'paused')
                 GROUP BY o.host ORDER BY o.host",
            )?;
            stmt.query_map([now - 7 * DAY_MS], |r| {
                let cooldown: Option<i64> = r.get(3)?;
                let last: Option<String> = r.get(5)?;
                let state = if last.as_deref() == Some("blocked") {
                    "blocked"
                } else if cooldown.is_some_and(|until| until > now) {
                    "paused"
                } else {
                    "ok"
                };
                Ok(StoreView {
                    host: r.get(0)?,
                    store: r.get(6)?,
                    items: r.get(1)?,
                    rung: r.get(2)?,
                    success_rate: r.get::<_, Option<f64>>(4)?.unwrap_or(1.0),
                    state,
                })
            })?
            .collect()
        })
    }

    /// Keeps the shipping the person typed for one store (`None` clears it, 0 is free). Display only: it is not part
    /// of the item's state, so it does not go through the aggregate.
    ///
    /// # Errors
    /// `NotFound` for an unknown offer, `Storage`.
    pub fn set_offer_shipping(&self, offer_id: &str, shipping: Option<i64>) -> Result<()> {
        let changed = self.read(|c| {
            c.execute(
                "UPDATE offers SET shipping_minor = ?2 WHERE id = ?1",
                params![offer_id, shipping],
            )
        })?;
        if changed == 0 {
            return Err(watch::WatchError::NotFound);
        }
        Ok(())
    }

    /// Settings → Diagnóstico.
    ///
    /// # Errors
    /// `Storage`.
    pub fn diagnostics(&self) -> Result<Diagnostics> {
        let images = self.image_stats()?;
        let (last, next, pending) = self.read(|c| {
            c.query_row(
                "SELECT (SELECT MAX(checked_at) FROM checks),
                        (SELECT MIN(o.next_check_at) FROM offers o JOIN watch_items i ON i.id = o.item_id
                         WHERE o.status != 'dropped' AND o.manual = 0 AND i.status = 'active'),
                        (SELECT COUNT(*) FROM alerts WHERE delivered = '{}')",
                [],
                |r| Ok((r.get::<_, Option<i64>>(0)?, r.get::<_, Option<i64>>(1)?, r.get(2)?)),
            )
        })?;
        Ok(Diagnostics {
            online: true,
            last_run_at: last.map(iso_utc),
            next_run_at: next.map(iso_utc),
            pending_alerts: pending,
            database_bytes: self.size_bytes(),
            image_count: images.0,
            image_bytes: images.1,
        })
    }
}

fn summary(c: &Connection, id: &str, now: i64) -> rusqlite::Result<Option<ItemSummary>> {
    Ok(summary_and_offers(c, id, now)?.map(|(summary, _)| summary))
}

/// The best price over time (D15): after each read, the lowest price among the offers whose last read is still
/// fresh at that moment. Input: `(offer_id, observed_at, price, interval_minutes)` in time order.
fn best_series(reads: &[(String, i64, i64, i64)]) -> Vec<PricePoint> {
    let mut last: HashMap<&str, (i64, i64, i64)> = HashMap::new();
    reads
        .iter()
        .map(|(offer, at, price, interval)| {
            last.insert(offer, (*at, *price, *interval));
            let best = last
                .values()
                .filter(|(read_at, _, interval)| is_fresh(Some(*read_at), *interval, *at))
                .map(|(_, price, _)| *price)
                .min();
            PricePoint {
                at: iso_utc(*at),
                price: best,
            }
        })
        .collect()
}

/// The row of an item plus its live offers (in the order they were added).
fn summary_and_offers(
    c: &Connection,
    id: &str,
    now: i64,
) -> rusqlite::Result<Option<(ItemSummary, Vec<OfferRow>)>> {
    let Some((name, status)) = c
        .query_row(
            "SELECT name, status FROM watch_items WHERE id = ?1",
            [id],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()?
    else {
        return Ok(None);
    };
    let mut stmt = c.prepare_cached(
        "SELECT o.url, o.host, o.status, o.interval_minutes, ob.price_minor, ob.observed_at,
                (SELECT outcome FROM checks WHERE offer_id = o.id ORDER BY checked_at DESC, rowid DESC LIMIT 1),
                (SELECT MAX(checked_at) FROM checks WHERE offer_id = o.id),
                COALESCE(NULLIF(o.store, ''), o.host), o.id, o.manual, o.shipping_minor
         FROM offers o
         LEFT JOIN observations ob ON ob.rowid = (SELECT rowid FROM observations WHERE offer_id = o.id
                                                  ORDER BY observed_at DESC, rowid DESC LIMIT 1)
         WHERE o.item_id = ?1 AND o.status != 'dropped' ORDER BY o.created_at, o.rowid",
    )?;
    let mut offers: Vec<OfferRow> = stmt
        .query_map([id], |r| {
            let outcome: Option<String> = r.get(6)?;
            Ok(OfferRow {
                id: r.get(9)?,
                url: r.get(0)?,
                host: r.get(1)?,
                store: r.get(8)?,
                status: r.get(2)?,
                interval: r.get(3)?,
                last_price: r.get(4)?,
                last_read_at: r.get(5)?,
                last_outcome: outcome.as_deref().and_then(OutcomeKind::parse),
                last_checked_at: r.get(7)?,
                manual: r.get(10)?,
                shipping: r.get(11)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;

    let paused = status == "paused";
    let buyable = |o: &OfferRow| {
        o.last_outcome != Some(OutcomeKind::OutOfStock) && is_fresh(o.last_read_at, o.interval, now)
    };
    let best = offers
        .iter()
        .filter(|o| buyable(o))
        .min_by_key(|o| o.last_price)
        .map(|o| o.url.clone());
    let all_broken = !offers.is_empty() && offers.iter().all(|o| o.status == "broken");
    let in_order = offers.clone();
    offers.sort_by_key(|o| std::cmp::Reverse(o.last_checked_at));
    let health = item_health(
        paused,
        offers
            .iter()
            .map(|o| offer_health(false, o.last_outcome, o.last_read_at, o.interval, now)),
    );
    let shown = best
        .and_then(|url| offers.iter().find(|o| o.url == url))
        .or_else(|| offers.iter().max_by_key(|o| o.last_read_at))
        .or(offers.first());

    // "Since the last check" compares the shown store with itself, never one store with another.
    let recent: Vec<i64> = c
        .prepare_cached("SELECT price_minor FROM observations WHERE offer_id = ?1 ORDER BY observed_at DESC, rowid DESC LIMIT 2")?
        .query_map([shown.map(|o| o.id.as_str()).unwrap_or_default()], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    // A week ago: the lowest price of the last day with a read at least 7 days old.
    let week_ago_price = c
        .query_row(
            "SELECT MIN(price_minor) FROM observations WHERE item_id = ?1 AND offer_id NOT IN (SELECT id FROM offers WHERE status = 'dropped') AND observed_at / ?3 =
               (SELECT MAX(observed_at) / ?3 FROM observations WHERE item_id = ?1 AND offer_id NOT IN (SELECT id FROM offers WHERE status = 'dropped') AND observed_at <= ?2)",
            params![id, now - 7 * DAY_MS, DAY_MS],
            |r| r.get(0),
        )
        .optional()?
        .flatten();
    let lowest_price = c.query_row(
        "SELECT MIN(price_minor) FROM observations WHERE item_id = ?1 AND offer_id NOT IN (SELECT id FROM offers WHERE status = 'dropped')",
        [id],
        |r| r.get(0),
    )?;
    let today = now.div_euclid(DAY_MS);
    let mut sparkline = vec![None; 30];
    let mut stmt = c.prepare_cached(
        "SELECT observed_at / ?3 AS day, MIN(price_minor) FROM observations
         WHERE item_id = ?1 AND offer_id NOT IN (SELECT id FROM offers WHERE status = 'dropped') AND observed_at >= ?2 GROUP BY day",
    )?;
    for row in stmt.query_map(params![id, (today - 29) * DAY_MS, DAY_MS], |r| {
        Ok((r.get::<_, i64>(0)?, r.get(1)?))
    })? {
        let (day, price) = row?;
        if let Some(slot) = usize::try_from(day - (today - 29))
            .ok()
            .and_then(|i| sparkline.get_mut(i))
        {
            *slot = Some(price);
        }
    }
    let target = rules(c, id)?.into_iter().find_map(|r| match r.policy {
        Policy::BelowTarget { target } if r.enabled => Some(target),
        _ => None,
    });

    let summary = ItemSummary {
        id: id.to_owned(),
        name,
        host: shown.map(|o| o.host.clone()).unwrap_or_default(),
        store: shown.map(|o| o.store.clone()).unwrap_or_default(),
        url: shown.map(|o| o.url.clone()).unwrap_or_default(),
        status: match status.as_str() {
            "active" if all_broken => "broken",
            "active" => "active",
            "paused" => "paused",
            "archived" => "archived",
            _ => "bought",
        },
        health: if health == Health::Stale && offers.iter().all(|o| o.last_read_at.is_none()) {
            Health::PriceNotFound.as_str()
        } else {
            health.as_str()
        },
        price: shown.and_then(|o| o.last_price),
        previous_price: recent.get(1).copied(),
        week_ago_price,
        lowest_price,
        target,
        sparkline,
        last_seen_at: offers
            .iter()
            .filter_map(|o| o.last_read_at)
            .max()
            .map(iso_utc),
        last_checked_at: offers
            .iter()
            .filter_map(|o| o.last_checked_at)
            .max()
            .map(iso_utc),
        offer_count: offers.len(),
        has_image: c.query_row(
            "SELECT EXISTS (SELECT 1 FROM item_images WHERE item_id = ?1 AND length(bytes) > 0)",
            [id],
            |r| r.get(0),
        )?,
    };
    Ok(Some((summary, in_order)))
}

fn rules(c: &Connection, item_id: &str) -> rusqlite::Result<Vec<AlertRule>> {
    let mut stmt = c.prepare_cached(
        "SELECT id, rule, enabled, armed FROM alert_rules WHERE item_id = ?1 ORDER BY position",
    )?;
    let rows = stmt
        .query_map([item_id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get(2)?,
                r.get(3)?,
            ))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(rows
        .into_iter()
        .filter_map(|(id, json, enabled, armed)| {
            serde_json::from_str::<Policy>(&json)
                .ok()
                .map(|policy| AlertRule {
                    id,
                    enabled,
                    policy,
                    armed,
                })
        })
        .collect())
}

impl Database {
    /// Whether some item has an offer or a search result with this canonical URL (the shell only opens known links).
    ///
    /// # Errors
    /// `Storage`.
    pub fn is_offer_url(&self, url: &str) -> Result<bool> {
        self.read(|c| {
            c.query_row(
                "SELECT EXISTS (SELECT 1 FROM offers WHERE url = ?1)
                     OR EXISTS (SELECT 1 FROM candidates WHERE url = ?1)",
                [url],
                |r| r.get(0),
            )
        })
    }
}
