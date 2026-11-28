//! Goals ("alert rules"): when one fires. A rule fires on the transition into its condition, not on every check.

use kernel::DAY_MS;
use serde::{Deserialize, Serialize};

/// A goal on an item, evaluated against the item's best fresh price.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlertRule {
    /// Rule id.
    pub id: String,
    /// Off rules are kept but never evaluated.
    pub enabled: bool,
    /// What the rule watches for.
    #[serde(flatten)]
    pub policy: Policy,
    /// False while the condition already holds, so it fires once per transition. Not part of the rule's JSON.
    #[serde(skip, default = "armed_default")]
    pub armed: bool,
}

const fn armed_default() -> bool {
    true
}

/// The kinds of goal. Field names match the frontend contract (`shared/gateway/types.ts`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Policy {
    /// Best price at or below a target (minor units).
    BelowTarget {
        /// Target in minor units of the item's currency.
        target: i64,
    },
    /// Best price `percent`% below the highest daily best price of the last `window_days`.
    DropPercent {
        /// 1..=90.
        percent: i64,
        /// Look-back window.
        #[serde(rename = "windowDays")]
        window_days: i64,
    },
    /// Best price lower than any price seen before, and at least [`NEW_LOW_STEP_PCT`]% below the last new low
    /// it alerted on, so a price that keeps falling alerts again without alerting on every cent.
    NewLow,
    /// In stock again after every offer was out of stock.
    BackInStock,
}

/// History the rules look at, loaded before the check is recorded.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct PriceWindow {
    /// Lowest price ever read for the item, across offers.
    pub lowest_ever: Option<i64>,
    /// `(day number since epoch, lowest read that day across offers)` for the last 90 days.
    pub daily_best: Vec<(i64, i64)>,
    /// Price of the last `NewLow` alert for the item, if any.
    pub last_new_low: Option<i64>,
}

/// How far below the last alerted new low a price must go to alert again.
pub const NEW_LOW_STEP_PCT: i64 = 1;

/// The facts a rule decides on.
#[derive(Debug, Clone, Copy)]
pub struct Facts<'a> {
    /// The item's best fresh price after this check, if any offer is fresh and in stock.
    pub best: Option<i64>,
    /// History before this check.
    pub window: &'a PriceWindow,
    /// When.
    pub now: i64,
}

impl Policy {
    /// Whether the condition holds now.
    #[must_use]
    pub fn holds(&self, facts: Facts<'_>) -> bool {
        let Some(best) = facts.best else { return false };
        match self {
            Self::BelowTarget { target } => best <= *target,
            Self::DropPercent {
                percent,
                window_days,
            } => {
                let since = facts.now.div_euclid(DAY_MS) - window_days;
                facts
                    .window
                    .daily_best
                    .iter()
                    .filter(|(day, _)| *day >= since)
                    .map(|(_, price)| *price)
                    .max()
                    .is_some_and(|reference| best * 100 <= reference * (100 - percent))
            }
            Self::NewLow => {
                facts.window.lowest_ever.is_some_and(|low| best < low)
                    && facts
                        .window
                        .last_new_low
                        .is_none_or(|last| best * 100 <= last * (100 - NEW_LOW_STEP_PCT))
            }
            Self::BackInStock => true,
        }
    }

    /// The alert kind it raises.
    #[must_use]
    pub const fn alert_kind(&self) -> AlertKind {
        match self {
            Self::BelowTarget { .. } => AlertKind::BelowTarget,
            Self::DropPercent { .. } => AlertKind::DropPercent,
            Self::NewLow => AlertKind::NewLow,
            Self::BackInStock => AlertKind::BackInStock,
        }
    }
}

/// What the `alerts.kind` column holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AlertKind {
    /// Goal price reached.
    BelowTarget,
    /// Dropped by a percentage.
    DropPercent,
    /// Lowest price ever.
    NewLow,
    /// Back in stock.
    BackInStock,
    /// Every offer failed N times in a row.
    ItemBroken,
    /// Google says a flight's prices turned low (flights only).
    VerdictLow,
}

impl AlertKind {
    /// Stable string, shared with the frontend.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::BelowTarget => "below_target",
            Self::DropPercent => "drop_percent",
            Self::NewLow => "new_low",
            Self::BackInStock => "back_in_stock",
            Self::ItemBroken => "item_broken",
            Self::VerdictLow => "verdict_low",
        }
    }

    /// Inverse of [`Self::as_str`].
    #[must_use]
    pub fn parse(text: &str) -> Option<Self> {
        [
            Self::BelowTarget,
            Self::DropPercent,
            Self::NewLow,
            Self::BackInStock,
            Self::ItemBroken,
            Self::VerdictLow,
        ]
        .into_iter()
        .find(|k| k.as_str() == text)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 100 * DAY_MS;

    fn facts(best: i64, window: &PriceWindow) -> Facts<'_> {
        Facts {
            best: Some(best),
            window,
            now: NOW,
        }
    }

    #[test]
    fn drop_percent_compares_with_the_highest_day_in_the_window() {
        let window = PriceWindow {
            lowest_ever: Some(90_000),
            daily_best: vec![(80, 200_000), (95, 100_000), (99, 98_000)],
            last_new_low: None,
        };
        let rule = Policy::DropPercent {
            percent: 10,
            window_days: 14,
        };
        assert!(
            rule.holds(facts(90_000, &window)),
            "10% below 100_000 (day 80 is outside the window)"
        );
        assert!(!rule.holds(facts(90_001, &window)));
        let wide = Policy::DropPercent {
            percent: 10,
            window_days: 30,
        };
        assert!(
            wide.holds(facts(180_000, &window)),
            "day 80 counts with a 30-day window"
        );
    }

    #[test]
    fn new_low_needs_history_and_a_strictly_lower_price() {
        let empty = PriceWindow::default();
        assert!(!Policy::NewLow.holds(facts(1, &empty)));
        let window = PriceWindow {
            lowest_ever: Some(5_000),
            daily_best: vec![],
            last_new_low: None,
        };
        assert!(!Policy::NewLow.holds(facts(5_000, &window)));
        assert!(Policy::NewLow.holds(facts(4_999, &window)));
    }

    #[test]
    fn new_low_alerts_again_only_one_step_below_the_last_alerted_low() {
        let window = PriceWindow {
            lowest_ever: Some(99_500),
            daily_best: vec![],
            last_new_low: Some(99_500),
        };
        assert!(
            !Policy::NewLow.holds(facts(99_000, &window)),
            "0.5% lower: noise"
        );
        assert!(Policy::NewLow.holds(facts(98_505, &window)), "1% lower");
    }

    #[test]
    fn no_fresh_price_never_holds() {
        let window = PriceWindow::default();
        let f = Facts {
            best: None,
            window: &window,
            now: NOW,
        };
        assert!(!Policy::BelowTarget { target: i64::MAX }.holds(f));
        assert!(!Policy::BackInStock.holds(f));
    }

    #[test]
    fn rule_json_matches_the_frontend_contract() {
        let rule: AlertRule = serde_json::from_str(
            r#"{"id":"r1","kind":"drop_percent","enabled":true,"percent":10,"windowDays":14}"#,
        )
        .unwrap_or_else(|e| panic!("{e}"));
        assert_eq!(
            rule.policy,
            Policy::DropPercent {
                percent: 10,
                window_days: 14
            }
        );
        assert!(rule.armed);
        let back = serde_json::to_value(&rule).unwrap_or_default();
        assert_eq!(back["windowDays"], 14);
        assert_eq!(back["kind"], "drop_percent");
    }
}
