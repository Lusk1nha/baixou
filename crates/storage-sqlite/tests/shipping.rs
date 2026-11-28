//! The shipping a person types for a store is kept, cleared, and refused for an unknown offer.

use storage_sqlite::Database;

#[test]
fn shipping_is_kept_cleared_and_unknown_offers_are_refused() {
    let db = Database::in_memory().unwrap();
    db.read(|c| {
        c.execute_batch(
            "INSERT INTO watch_items (id, kind, name, spec, status, created_at) VALUES ('i', 'product', 'x', '{}', 'active', 1);
             INSERT INTO offers (id, item_id, url, host, status, interval_minutes, next_check_at, consecutive_failures, created_at)
             VALUES ('o', 'i', 'https://loja.com.br/p', 'loja.com.br', 'active', 360, 0, 0, 1);",
        )
    })
    .unwrap();
    let shipping = |db: &Database| {
        db.read(|c| {
            c.query_row(
                "SELECT shipping_minor FROM offers WHERE id = 'o'",
                [],
                |r| r.get::<_, Option<i64>>(0),
            )
        })
        .unwrap()
    };
    assert_eq!(shipping(&db), None);
    db.set_offer_shipping("o", Some(2900)).unwrap();
    assert_eq!(shipping(&db), Some(2900));
    db.set_offer_shipping("o", Some(0)).unwrap();
    assert_eq!(shipping(&db), Some(0));
    db.set_offer_shipping("o", None).unwrap();
    assert_eq!(shipping(&db), None);
    assert!(db.set_offer_shipping("nope", Some(1)).is_err());
}
