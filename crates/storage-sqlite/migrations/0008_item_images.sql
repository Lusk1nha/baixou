-- A cache of product pictures, one per item. Not history: it can be emptied from Settings and refills on its own.
-- An empty `bytes` means "tried and gave up" so a dead link is not retried every minute.
CREATE TABLE item_images (
  item_id    TEXT PRIMARY KEY REFERENCES watch_items (id),
  mime       TEXT NOT NULL,
  bytes      BLOB NOT NULL,
  fetched_at INTEGER NOT NULL
);
