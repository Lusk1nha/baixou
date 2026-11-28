//! Alert delivery rules: what a notification carries, when not to push one.

use kernel::DAY_MS;

use super::rules::AlertKind;

/// An undelivered alert, with what a notification needs to say it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AlertNotice {
    /// Alert id (delivery is idempotent by it, per channel).
    pub alert_id: String,
    /// Item.
    pub item_id: String,
    /// Item name.
    pub item_name: String,
    /// Store of the offer behind the alert.
    pub store: String,
    /// Page of that offer (empty when unknown), so a notification can open it.
    pub url: String,
    /// Kind.
    pub kind: AlertKind,
    /// Price when it fired.
    pub price_minor: Option<i64>,
    /// Price read just before.
    pub previous_minor: Option<i64>,
    /// Unix ms.
    pub created_at: i64,
}

/// An alert older than this is not pushed any more (it stays in the feed): a laptop closed for a week must not
/// open to a burst of stale notifications.
pub const DELIVERY_MAX_AGE_MS: i64 = DAY_MS;

/// Quiet hours, local time: from 22:00 to 08:00 alerts wait in the outbox (Settings → "Silêncio à noite").
pub const QUIET_FROM_HOUR: u8 = 22;
/// End of quiet hours.
pub const QUIET_UNTIL_HOUR: u8 = 8;

/// One check can fire several goals at once (a new low that also meets the target): the person gets one
/// notification, the most important one; the rest are delivered with it. Input in outbox order, output groups of
/// `(the notice to send, every alert id it covers)`.
#[must_use]
pub fn one_per_check(pending: Vec<AlertNotice>) -> Vec<(AlertNotice, Vec<String>)> {
    let mut groups: Vec<(AlertNotice, Vec<String>)> = Vec::new();
    for notice in pending {
        match groups
            .iter_mut()
            .find(|(n, _)| n.item_id == notice.item_id && n.created_at == notice.created_at)
        {
            Some((shown, ids)) => {
                ids.push(notice.alert_id.clone());
                if rank(notice.kind) < rank(shown.kind) {
                    *shown = notice;
                }
            }
            None => {
                let ids = vec![notice.alert_id.clone()];
                groups.push((notice, ids));
            }
        }
    }
    groups
}

const fn rank(kind: AlertKind) -> u8 {
    match kind {
        AlertKind::BelowTarget => 0,
        AlertKind::DropPercent => 1,
        AlertKind::NewLow => 2,
        AlertKind::BackInStock => 3,
        AlertKind::ItemBroken => 4,
        AlertKind::VerdictLow => 5,
    }
}

/// Whether a local hour (0–23) falls in quiet hours.
#[must_use]
pub const fn is_quiet_hour(hour: u8) -> bool {
    hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR
}

#[cfg(test)]
mod tests {
    use super::*;

    fn notice(id: &str, item: &str, at: i64, kind: AlertKind) -> AlertNotice {
        AlertNotice {
            alert_id: id.into(),
            item_id: item.into(),
            item_name: item.into(),
            store: String::new(),
            url: String::new(),
            kind,
            price_minor: None,
            previous_minor: None,
            created_at: at,
        }
    }

    #[test]
    fn one_notification_per_check_showing_the_goal_first() {
        let groups = one_per_check(vec![
            notice("a", "ps5", 1, AlertKind::NewLow),
            notice("b", "ps5", 1, AlertKind::BelowTarget),
            notice("c", "ps5", 2, AlertKind::NewLow),
            notice("d", "tv", 1, AlertKind::NewLow),
        ]);
        let shown: Vec<_> = groups
            .iter()
            .map(|(n, ids)| (n.alert_id.as_str(), ids.len()))
            .collect();
        assert_eq!(shown, [("b", 2), ("c", 1), ("d", 1)]);
    }

    #[test]
    fn quiet_hours_wrap_around_midnight() {
        assert!(is_quiet_hour(22) && is_quiet_hour(23) && is_quiet_hour(0) && is_quiet_hour(7));
        assert!(!is_quiet_hour(8) && !is_quiet_hour(12) && !is_quiet_hour(21));
    }
}
