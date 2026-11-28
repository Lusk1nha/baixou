//! The product picture cache (migration 0008). A cache, not history: Settings can empty it.

use rusqlite::{OptionalExtension, params};
use watch::Result;

use crate::Database;

impl Database {
    /// The next item that has a picture address and no cached picture (nor a failed try): `(item id, address)`.
    ///
    /// # Errors
    /// `Storage`.
    pub fn next_missing_image(&self) -> Result<Option<(String, String)>> {
        self.read(|c| {
            c.query_row(
                "SELECT i.id, i.image_url FROM watch_items i
                 WHERE i.status IN ('active', 'paused') AND i.image_url IS NOT NULL AND i.image_url != ''
                   AND NOT EXISTS (SELECT 1 FROM item_images m WHERE m.item_id = i.id)
                 ORDER BY i.created_at DESC LIMIT 1",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
        })
    }

    /// Keeps a picture; empty `bytes` records a failed try.
    ///
    /// # Errors
    /// `Storage`.
    pub fn save_image(&self, item_id: &str, mime: &str, bytes: &[u8], now: i64) -> Result<()> {
        self.read(|c| {
            c.execute(
                "INSERT INTO item_images (item_id, mime, bytes, fetched_at) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT (item_id) DO UPDATE SET mime = ?2, bytes = ?3, fetched_at = ?4",
                params![item_id, mime, bytes, now],
            )
            .map(drop)
        })
    }

    /// The cached picture of an item: `(mime, bytes)`.
    ///
    /// # Errors
    /// `Storage`.
    pub fn image(&self, item_id: &str) -> Result<Option<(String, Vec<u8>)>> {
        self.read(|c| {
            c.query_row(
                "SELECT mime, bytes FROM item_images WHERE item_id = ?1 AND length(bytes) > 0",
                [item_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
        })
    }

    /// How many pictures are cached and how many bytes they take.
    ///
    /// # Errors
    /// `Storage`.
    pub fn image_stats(&self) -> Result<(i64, i64)> {
        self.read(|c| {
            c.query_row(
                "SELECT COUNT(*), COALESCE(SUM(length(bytes)), 0) FROM item_images WHERE length(bytes) > 0",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
        })
    }

    /// Empties the cache, failed tries included (they are tried again).
    ///
    /// # Errors
    /// `Storage`.
    pub fn clear_images(&self) -> Result<()> {
        self.read(|c| c.execute("DELETE FROM item_images", []).map(drop))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(db: &Database, id: &str, image: Option<&str>) {
        db.read(|c| {
            c.execute(
                "INSERT INTO watch_items (id, kind, name, spec, status, image_url, created_at) VALUES (?1, 'product', 'x', '{}', 'active', ?2, 1)",
                params![id, image],
            )
            .map(drop)
        })
        .unwrap();
    }

    #[test]
    fn a_picture_is_fetched_once_kept_and_cleared() {
        let db = Database::in_memory().unwrap();
        item(&db, "a", Some("https://x/a.jpg"));
        item(&db, "b", None);
        assert_eq!(db.next_missing_image().unwrap().unwrap().0, "a");
        db.save_image("a", "image/jpeg", &[1, 2, 3], 5).unwrap();
        assert_eq!(db.next_missing_image().unwrap(), None);
        assert_eq!(db.image("a").unwrap().unwrap().1, vec![1, 2, 3]);
        assert_eq!(db.image_stats().unwrap(), (1, 3));
        // A failed try is remembered but is not a picture.
        item(&db, "c", Some("https://x/c.jpg"));
        db.save_image("c", "", &[], 6).unwrap();
        assert_eq!(db.next_missing_image().unwrap(), None);
        assert!(db.image("c").unwrap().is_none());
        db.clear_images().unwrap();
        assert_eq!(db.image_stats().unwrap(), (0, 0));
        assert!(db.next_missing_image().unwrap().is_some());
    }
}
