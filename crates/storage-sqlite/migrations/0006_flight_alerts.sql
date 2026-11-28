-- Flight alerts (Phase 7): the same outbox as `alerts`, for flight watches. A sibling table because `alerts.item_id`
-- must reference `watch_items`. The notifier and the feed read both; nothing is deleted.
CREATE TABLE flight_alerts (
  id             TEXT PRIMARY KEY,
  flight_id      TEXT NOT NULL REFERENCES flight_watches(id),
  kind           TEXT NOT NULL,                -- new_low
  price_minor    INTEGER NOT NULL,             -- the chosen fare when it fired
  previous_minor INTEGER NOT NULL,             -- the lowest chosen fare before it
  created_at     INTEGER NOT NULL,
  delivered      TEXT NOT NULL DEFAULT '{}',   -- JSON: channel -> delivered_at
  seen_at        INTEGER
);
CREATE INDEX flight_alerts_time ON flight_alerts(created_at);
