//! Read side: one query per screen, returning the DTO the screen needs (docs/ARCHITECTURE.md, "Read side").
//! Field names follow the frontend contract (`apps/desktop/src/shared/gateway/types.ts`).

use kernel::{DAY_MS, iso_utc};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use watch::{AlertRule, Health, OutcomeKind, Policy, Result, is_fresh, item_health, offer_health};

use crate::Database;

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
}

struct OfferRow {
    url: String,
    host: String,
    store: String,
    status: String,
    interval: i64,
    last_price: Option<i64>,
    last_read_at: Option<i64>,
    last_outcome: Option<OutcomeKind>,
    last_checked_at: Option<i64>,
}

impl Database {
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
            let Some(summary) = summary(c, id, now)? else { return Ok(None) };
            let created_at: i64 = c.query_row("SELECT created_at FROM watch_items WHERE id = ?1", [id], |r| r.get(0))?;
            let mut stmt = c.prepare_cached(
                "SELECT observed_at, price_minor FROM observations WHERE item_id = ?1 AND observed_at >= ?2
                 ORDER BY observed_at, rowid",
            )?;
            // ponytail: one series of every read; with several offers (Phase 6) this becomes the best-price series.
            let history = stmt
                .query_map(params![id, now - 365 * DAY_MS], |r| {
                    Ok(PricePoint { at: iso_utc(r.get(0)?), price: Some(r.get(1)?) })
                })?
                .collect::<rusqlite::Result<_>>()?;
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
            Ok(Some(ItemDetail { summary, created_at: iso_utc(created_at), history, checks, rules: rules(c, id)? }))
        })
    }

    /// The alerts feed, newest first.
    ///
    /// # Errors
    /// `Storage`.
    pub fn alerts_feed(&self) -> Result<Vec<AlertView>> {
        self.read(|c| {
            let mut stmt = c.prepare_cached(
                "SELECT a.id, a.item_id, i.name, COALESCE(NULLIF(o.store, ''), o.host, ''), a.kind, a.price_minor,
                        (SELECT price_minor FROM observations WHERE item_id = a.item_id AND observed_at < a.created_at
                         ORDER BY observed_at DESC, rowid DESC LIMIT 1),
                        a.created_at, a.seen_at IS NOT NULL
                 FROM alerts a JOIN watch_items i ON i.id = a.item_id LEFT JOIN offers o ON o.id = a.offer_id
                 ORDER BY a.created_at DESC, a.rowid DESC LIMIT 200",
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
                 WHERE o.status != 'dropped' AND i.status IN ('active', 'paused')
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

    /// Settings → Diagnóstico.
    ///
    /// # Errors
    /// `Storage`.
    pub fn diagnostics(&self) -> Result<Diagnostics> {
        let (last, next, pending) = self.read(|c| {
            c.query_row(
                "SELECT (SELECT MAX(checked_at) FROM checks),
                        (SELECT MIN(o.next_check_at) FROM offers o JOIN watch_items i ON i.id = o.item_id
                         WHERE o.status != 'dropped' AND i.status = 'active'),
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
        })
    }
}

fn summary(c: &Connection, id: &str, now: i64) -> rusqlite::Result<Option<ItemSummary>> {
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
                COALESCE(NULLIF(o.store, ''), o.host)
         FROM offers o
         LEFT JOIN observations ob ON ob.rowid = (SELECT rowid FROM observations WHERE offer_id = o.id
                                                  ORDER BY observed_at DESC, rowid DESC LIMIT 1)
         WHERE o.item_id = ?1 AND o.status != 'dropped' ORDER BY o.created_at, o.rowid",
    )?;
    let mut offers: Vec<OfferRow> = stmt
        .query_map([id], |r| {
            let outcome: Option<String> = r.get(6)?;
            Ok(OfferRow {
                url: r.get(0)?,
                host: r.get(1)?,
                store: r.get(8)?,
                status: r.get(2)?,
                interval: r.get(3)?,
                last_price: r.get(4)?,
                last_read_at: r.get(5)?,
                last_outcome: outcome.as_deref().and_then(OutcomeKind::parse),
                last_checked_at: r.get(7)?,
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

    let recent: Vec<i64> = c
        .prepare_cached("SELECT price_minor FROM observations WHERE item_id = ?1 ORDER BY observed_at DESC, rowid DESC LIMIT 2")?
        .query_map([id], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    let week_ago_price = c
        .query_row(
            "SELECT price_minor FROM observations WHERE item_id = ?1 AND observed_at <= ?2
             ORDER BY observed_at DESC, rowid DESC LIMIT 1",
            params![id, now - 7 * DAY_MS],
            |r| r.get(0),
        )
        .optional()?;
    let lowest_price = c.query_row(
        "SELECT MIN(price_minor) FROM observations WHERE item_id = ?1",
        [id],
        |r| r.get(0),
    )?;
    let today = now.div_euclid(DAY_MS);
    let mut sparkline = vec![None; 30];
    let mut stmt = c.prepare_cached(
        "SELECT observed_at / ?3 AS day, MIN(price_minor) FROM observations
         WHERE item_id = ?1 AND observed_at >= ?2 GROUP BY day",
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

    Ok(Some(ItemSummary {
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
    }))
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
    /// Whether some item has an offer with this canonical URL (the shell only opens known links).
    ///
    /// # Errors
    /// `Storage`.
    pub fn is_offer_url(&self, url: &str) -> Result<bool> {
        self.read(|c| {
            c.query_row(
                "SELECT EXISTS (SELECT 1 FROM offers WHERE url = ?1)",
                [url],
                |r| r.get(0),
            )
        })
    }
}
