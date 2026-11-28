//! What the person decided about a store's probable results comes back on its pending candidates.

use storage_sqlite::Database;

#[test]
fn a_pending_candidate_carries_the_record_of_its_store() {
    let db = Database::in_memory().unwrap();
    db.read(|c| {
        c.execute_batch(
            "INSERT INTO watch_items (id, kind, name, spec, status, created_at) VALUES ('i', 'product', 'x', '{}', 'active', 1);",
        )
    })
    .unwrap();
    let add = |n: u32, host: &str, verdict: &str, status: &str| {
        db.read(|c| {
            c.execute(
                "INSERT INTO candidates (id, item_id, url, host, store, title, match, reasons, status, found_at)
                 VALUES (?1, 'i', ?2, ?3, ?3, 't', ?4, '[]', ?5, 1)",
                rusqlite::params![format!("c{n}"), format!("https://{host}/{n}"), host, verdict, status],
            )
            .map(drop)
        })
        .unwrap();
    };
    // Kabum: 3 probable accepted, 1 rejected, and a proven one that does not count. Amazon: 2 rejected.
    for (n, status) in ["accepted", "accepted", "accepted", "rejected"]
        .into_iter()
        .enumerate()
    {
        add(
            u32::try_from(n).unwrap(),
            "kabum.com.br",
            "probable",
            status,
        );
    }
    add(10, "kabum.com.br", "same", "accepted");
    add(11, "amazon.com.br", "probable", "rejected");
    add(12, "amazon.com.br", "probable", "rejected");
    add(20, "kabum.com.br", "probable", "pending");
    add(21, "amazon.com.br", "probable", "pending");
    let detail = db.item_detail("i", 2).unwrap().unwrap();
    let record = |store: &str| {
        let c = detail.candidates.iter().find(|c| c.store == store).unwrap();
        (c.host_record.accepted, c.host_record.rejected)
    };
    assert_eq!(record("kabum.com.br"), (3, 1));
    assert_eq!(record("amazon.com.br"), (0, 2));
}
