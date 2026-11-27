use kernel::{HOUR_MS, Money};

use super::{
    item::*,
    offer::{Offer, OfferStatus, SUSPICIOUS_RECHECK_MS},
    outcome::{CheckOutcome, Listing, OutcomeKind},
    rules::{AlertKind, AlertRule, Policy, PriceWindow},
};

const T0: i64 = 1_800_000_000_000;

fn read(minor: i64) -> CheckOutcome {
    CheckOutcome::Read {
        price: Money::new(minor, "BRL"),
        list_price: None,
        listing: Listing::default(),
    }
}

fn offer(id: &str) -> Offer {
    Offer {
        id: id.into(),
        url: format!("https://{id}.com.br/p"),
        host: format!("{id}.com.br"),
        store: id.into(),
        title: None,
        seller: None,
        status: OfferStatus::Active,
        interval_minutes: 360,
        next_check_at: T0,
        consecutive_failures: 0,
        suspect_minor: None,
        last_read: None,
        last_outcome: None,
        created_at: T0,
    }
}

fn item(offers: &[&str], rules: Vec<Policy>) -> WatchItem {
    WatchItem {
        id: "i".into(),
        name: "PS5".into(),
        identity: Default::default(),
        status: ItemStatus::Active,
        offers: offers.iter().map(|id| offer(id)).collect(),
        rules: rules
            .into_iter()
            .enumerate()
            .map(|(i, policy)| AlertRule {
                id: format!("r{i}"),
                enabled: true,
                policy,
                armed: true,
            })
            .collect(),
        bought: None,
        image_url: None,
        created_at: T0,
    }
}

fn record(item: &mut WatchItem, offer: &str, outcome: CheckOutcome, at: i64) -> Recorded {
    item.record_outcome(offer, outcome, &PriceWindow::default(), at)
        .unwrap_or_else(|e| panic!("{e}"))
}

#[test]
fn goal_fires_once_on_the_transition_and_rearms_when_it_stops_holding() {
    let mut it = item(&["kabum"], vec![Policy::BelowTarget { target: 400_000 }]);
    assert!(
        record(&mut it, "kabum", read(450_000), T0)
            .alerts
            .is_empty()
    );
    let fired = record(&mut it, "kabum", read(399_000), T0 + HOUR_MS).alerts;
    assert_eq!(fired.len(), 1);
    assert_eq!(
        (fired[0].kind, fired[0].price_minor),
        (AlertKind::BelowTarget, Some(399_000))
    );
    assert!(
        record(&mut it, "kabum", read(398_000), T0 + 2 * HOUR_MS)
            .alerts
            .is_empty(),
        "still below: no repeat"
    );
    assert!(
        record(&mut it, "kabum", read(420_000), T0 + 3 * HOUR_MS)
            .alerts
            .is_empty()
    );
    assert_eq!(
        record(&mut it, "kabum", read(390_000), T0 + 4 * HOUR_MS)
            .alerts
            .len(),
        1,
        "re-armed"
    );
}

#[test]
fn a_big_jump_is_suspicious_until_a_second_read_confirms_it() {
    let mut it = item(&["kabum"], vec![Policy::BelowTarget { target: 300_000 }]);
    record(&mut it, "kabum", read(450_000), T0);
    let first = record(&mut it, "kabum", read(45_000), T0 + HOUR_MS);
    assert_eq!(first.kind, OutcomeKind::Suspicious);
    assert!(
        first.observation.is_none() && first.alerts.is_empty(),
        "never alert from a suspicious read"
    );
    assert_eq!(
        it.offers[0].next_check_at,
        T0 + HOUR_MS + SUSPICIOUS_RECHECK_MS
    );
    let second = record(&mut it, "kabum", read(45_000), T0 + 2 * HOUR_MS);
    assert_eq!(second.kind, OutcomeKind::Read);
    assert_eq!(second.alerts.len(), 1);
}

#[test]
fn best_price_is_the_lowest_fresh_offer_and_names_it() {
    let mut it = item(
        &["kabum", "amazon"],
        vec![Policy::BelowTarget { target: 440_000 }],
    );
    record(&mut it, "amazon", read(430_000), T0);
    record(&mut it, "kabum", read(450_000), T0);
    let (offer, price) = it.best_price(T0).unwrap_or_else(|| panic!("no best"));
    assert_eq!((offer.id.as_str(), price.minor), ("amazon", 430_000));
    // Amazon goes stale (no read for > 2 intervals); Kabum keeps reading: the old low no longer counts.
    let later = T0 + 13 * HOUR_MS;
    record(&mut it, "kabum", read(449_000), later);
    assert_eq!(
        it.best_price(later).map(|(o, _)| o.id.as_str()),
        Some("kabum")
    );
}

#[test]
fn three_failures_break_an_offer_and_the_item_alerts_once_when_all_are_broken() {
    let mut it = item(&["kabum", "amazon"], vec![]);
    let blocked = || CheckOutcome::Blocked {
        signal: "http_403".into(),
    };
    for n in 0..3 {
        assert!(
            record(&mut it, "kabum", blocked(), T0 + n)
                .alerts
                .is_empty()
        );
    }
    assert_eq!(it.offers[0].status, OfferStatus::Broken);
    record(&mut it, "amazon", CheckOutcome::Gone, T0);
    record(&mut it, "amazon", CheckOutcome::Gone, T0);
    let last = record(&mut it, "amazon", CheckOutcome::Gone, T0);
    assert_eq!(
        last.alerts.iter().map(|a| a.kind).collect::<Vec<_>>(),
        vec![AlertKind::ItemBroken]
    );
    assert!(
        record(&mut it, "amazon", CheckOutcome::Gone, T0)
            .alerts
            .is_empty(),
        "no duplicate"
    );
    record(&mut it, "kabum", read(1_000), T0);
    assert_eq!(it.offers[0].status, OfferStatus::Active);
    assert_eq!(it.offers[0].consecutive_failures, 0);
}

#[test]
fn network_errors_never_break_an_offer() {
    let mut it = item(&["kabum"], vec![]);
    for _ in 0..5 {
        record(&mut it, "kabum", CheckOutcome::Network, T0);
    }
    assert_eq!(
        (it.offers[0].status, it.offers[0].consecutive_failures),
        (OfferStatus::Active, 0)
    );
}

#[test]
fn failures_back_off() {
    let mut it = item(&["kabum"], vec![]);
    record(
        &mut it,
        "kabum",
        CheckOutcome::PriceNotFound(Listing::default()),
        T0,
    );
    assert_eq!(it.offers[0].next_check_at, T0 + 12 * HOUR_MS);
    record(
        &mut it,
        "kabum",
        CheckOutcome::PriceNotFound(Listing::default()),
        T0,
    );
    assert_eq!(
        it.offers[0].next_check_at,
        T0 + 24 * HOUR_MS,
        "capped at a day"
    );
}

#[test]
fn back_in_stock_fires_only_after_every_offer_was_out() {
    let mut it = item(&["kabum"], vec![]);
    record(&mut it, "kabum", read(100_000), T0);
    it.set_rules(
        vec![AlertRule {
            id: "b".into(),
            enabled: true,
            policy: Policy::BackInStock,
            armed: true,
        }],
        &PriceWindow::default(),
        T0,
    );
    assert!(!it.rules[0].armed, "already in stock when set");
    assert!(
        record(&mut it, "kabum", read(100_000), T0 + HOUR_MS)
            .alerts
            .is_empty()
    );
    record(
        &mut it,
        "kabum",
        CheckOutcome::OutOfStock(Listing::default()),
        T0 + 2 * HOUR_MS,
    );
    let back = record(&mut it, "kabum", read(100_000), T0 + 3 * HOUR_MS).alerts;
    assert_eq!(
        back.iter().map(|a| a.kind).collect::<Vec<_>>(),
        vec![AlertKind::BackInStock]
    );
}

#[test]
fn archived_and_bought_items_are_final() {
    let mut it = item(&["kabum"], vec![]);
    it.mark_bought(Money::new(400_000, "BRL"), T0)
        .unwrap_or_else(|e| panic!("{e}"));
    assert!(it.archive().is_err());
    assert!(it.pause().is_err());
    assert!(
        it.record_outcome("kabum", read(1), &PriceWindow::default(), T0)
            .is_err()
    );
    let mut it = item(&["kabum"], vec![]);
    assert!(it.mark_bought(Money::new(0, "BRL"), T0).is_err());
    it.pause().unwrap_or_else(|e| panic!("{e}"));
    assert!(it.pause().is_err());
    it.archive().unwrap_or_else(|e| panic!("{e}"));
}
