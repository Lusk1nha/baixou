-- Discovery (Phase 6): what searches found in other stores for each item, the policy's verdict and the user's. A
-- rejected link is never suggested again for that item (UNIQUE), and nothing here is deleted.
CREATE TABLE candidates (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES watch_items(id),
  url         TEXT NOT NULL,                  -- canonical
  host        TEXT NOT NULL,
  store       TEXT NOT NULL,
  title       TEXT NOT NULL,
  price_minor INTEGER,
  seller      TEXT,
  match       TEXT NOT NULL,                  -- same | probable | different
  reasons     TEXT NOT NULL,                  -- JSON array of codes, e.g. ["mpn_equal"] or ["inch_conflict"]
  status      TEXT NOT NULL,                  -- pending | accepted | rejected
  found_at    INTEGER NOT NULL,
  UNIQUE (item_id, url)
);
CREATE INDEX candidates_item ON candidates(item_id);

-- When the item was last searched in other stores (the weekly re-search picks the oldest).
ALTER TABLE watch_items ADD COLUMN searched_at INTEGER;
