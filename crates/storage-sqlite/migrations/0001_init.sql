-- First schema (docs/DATA.md). Times are unix milliseconds (UTC); money is integer minor units + currency.
CREATE TABLE watch_items (
  id                  TEXT PRIMARY KEY,
  kind                TEXT NOT NULL,              -- product | flight
  name                TEXT NOT NULL,
  spec                TEXT NOT NULL,              -- JSON: product identity, or flight route
  status              TEXT NOT NULL,              -- active | paused | archived | bought
  price_paid_minor    INTEGER,
  price_paid_currency TEXT,
  bought_at           INTEGER,
  image_url           TEXT,
  created_at          INTEGER NOT NULL
);

CREATE TABLE offers (
  id                   TEXT PRIMARY KEY,
  item_id              TEXT NOT NULL REFERENCES watch_items(id),
  url                  TEXT NOT NULL,
  host                 TEXT NOT NULL,
  title                TEXT,
  seller               TEXT,
  status               TEXT NOT NULL,             -- active | broken | dropped
  origin               TEXT NOT NULL DEFAULT 'pasted',
  interval_minutes     INTEGER NOT NULL,
  next_check_at        INTEGER NOT NULL,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  suspect_minor        INTEGER,                   -- a suspicious price waiting for a second matching read
  created_at           INTEGER NOT NULL,
  UNIQUE (item_id, url)
);
CREATE INDEX offers_item ON offers(item_id);
CREATE INDEX offers_due ON offers(status, next_check_at);

CREATE TABLE alert_rules (
  id       TEXT PRIMARY KEY,
  item_id  TEXT NOT NULL REFERENCES watch_items(id),
  position INTEGER NOT NULL,
  rule     TEXT NOT NULL,                         -- JSON, the frontend's AlertRule without id/enabled
  enabled  INTEGER NOT NULL,
  armed    INTEGER NOT NULL
);
CREATE INDEX alert_rules_item ON alert_rules(item_id);

CREATE TABLE observations (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES watch_items(id),
  offer_id    TEXT NOT NULL REFERENCES offers(id),
  price_minor INTEGER NOT NULL,
  list_minor  INTEGER,
  currency    TEXT NOT NULL,
  source      TEXT NOT NULL,
  observed_at INTEGER NOT NULL
);
CREATE INDEX observations_item_time ON observations(item_id, observed_at);
CREATE INDEX observations_offer_time ON observations(offer_id, observed_at);

CREATE TABLE checks (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES watch_items(id),
  offer_id    TEXT NOT NULL REFERENCES offers(id),
  outcome     TEXT NOT NULL,
  source      TEXT NOT NULL,
  rung        INTEGER,
  duration_ms INTEGER NOT NULL,
  checked_at  INTEGER NOT NULL
);
CREATE INDEX checks_item_time ON checks(item_id, checked_at);
CREATE INDEX checks_offer_time ON checks(offer_id, checked_at);

CREATE TABLE alerts (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES watch_items(id),
  rule_id     TEXT,
  offer_id    TEXT,
  kind        TEXT NOT NULL,
  price_minor INTEGER,
  created_at  INTEGER NOT NULL,
  delivered   TEXT NOT NULL DEFAULT '{}',        -- JSON: channel -> delivered_at
  seen_at     INTEGER
);
CREATE INDEX alerts_time ON alerts(created_at);

CREATE TABLE host_profiles (
  host           TEXT PRIMARY KEY,
  rung           INTEGER NOT NULL,
  blocked_streak INTEGER NOT NULL DEFAULT 0,
  cooldown_until INTEGER,
  updated_at     INTEGER NOT NULL
);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
