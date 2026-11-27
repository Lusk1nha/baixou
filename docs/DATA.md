# Data

One embedded **SQLite** file in the app data directory, accessed only through repository ports. No external
database, no sync between users: each person's install is independent.

## What is stored

| Data                 | Sensitivity | Table                |
| -------------------- | ----------- | -------------------- |
| What the user watches | Medium (reveals interests, plans, trips) | `watch_items`, `offers`, `alert_rules` |
| Candidates found in other stores | Low | `candidates`        |
| Price history        | Low         | `observations`       |
| Every check (outcome, timing) | Low | `checks`        |
| Alerts (outbox)      | Low         | `alerts`             |
| Per-host fetch rung, circuit breaker | Low | `host_profiles` |
| Settings, Telegram token, AI key | **High** (the token can send messages as the bot; the key spends money) | `settings` |

## Schema (first migration, indicative)

```sql
CREATE TABLE watch_items (
  id               TEXT PRIMARY KEY,          -- uuidv7
  kind             TEXT NOT NULL,             -- 'product' | 'flight'
  name             TEXT NOT NULL,
  spec             TEXT NOT NULL,             -- JSON: product identity (gtin, brand, mpn, attributes) or flight route
  status           TEXT NOT NULL,             -- active | paused | archived | bought
  price_paid_minor INTEGER,                   -- set when bought
  bought_offer_id  TEXT,                      -- where it was bought
  bought_at        TEXT,
  image_path       TEXT,                      -- local cached product image
  created_at       TEXT NOT NULL
);

CREATE TABLE offers (                         -- one place the price is read; the unit that gets checked
  id               TEXT PRIMARY KEY,
  item_id          TEXT NOT NULL REFERENCES watch_items(id) ON DELETE CASCADE,
  url              TEXT NOT NULL,             -- canonical: tracking params stripped (e.g. amazon /dp/<ASIN>)
  host             TEXT NOT NULL,
  title            TEXT,                      -- the store's own title, kept for matching and display
  seller           TEXT,                      -- marketplace seller when the page says so
  status           TEXT NOT NULL,             -- active | broken | dropped
  origin           TEXT NOT NULL,             -- pasted | found (accepted from a candidate)
  interval_minutes INTEGER NOT NULL,
  next_check_at    TEXT NOT NULL,             -- UTC, ISO-8601
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL,
  UNIQUE (item_id, url)
);
CREATE INDEX offers_due ON offers(status, next_check_at);

CREATE TABLE alert_rules (
  id       TEXT PRIMARY KEY,
  item_id  TEXT NOT NULL REFERENCES watch_items(id) ON DELETE CASCADE,
  rule     TEXT NOT NULL,                     -- JSON: below_target | drop_percent | new_low
  armed    INTEGER NOT NULL DEFAULT 1         -- 0 while the condition already holds (fire on transition only)
);

CREATE TABLE observations (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES watch_items(id) ON DELETE CASCADE,  -- denormalised: the item chart reads by item
  offer_id    TEXT NOT NULL REFERENCES offers(id),
  price_minor INTEGER NOT NULL,               -- the lowest price anyone can pay (cash/Pix), SOURCES.md "Which price"
  list_minor  INTEGER,                        -- the card/list price when the page shows a different one
  currency    TEXT NOT NULL,
  available   INTEGER NOT NULL,
  detail      TEXT,                           -- JSON: e.g. cheapest departure date for a flight window
  source      TEXT NOT NULL,                  -- which adapter answered
  observed_at TEXT NOT NULL
);
CREATE INDEX observations_item_time ON observations(item_id, observed_at);

CREATE TABLE checks (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES watch_items(id) ON DELETE CASCADE,
  offer_id    TEXT NOT NULL REFERENCES offers(id),
  outcome     TEXT NOT NULL,                  -- read | out_of_stock | blocked | price_not_found | gone | network | suspicious
  source      TEXT NOT NULL,
  rung        INTEGER,
  duration_ms INTEGER NOT NULL,
  checked_at  TEXT NOT NULL                   -- never page content, only the outcome
);
CREATE INDEX checks_offer_time ON checks(offer_id, checked_at);

CREATE TABLE alerts (                         -- outbox: written in the check's transaction, delivered later
  id           TEXT PRIMARY KEY,
  item_id      TEXT NOT NULL REFERENCES watch_items(id) ON DELETE CASCADE,
  rule_id      TEXT,                          -- empty for item_broken
  offer_id     TEXT,                          -- the offer that set the best price
  kind         TEXT NOT NULL,                 -- below_target | drop_percent | new_low | back_in_stock | item_broken
  price_minor  INTEGER,
  created_at   TEXT NOT NULL,
  delivered    TEXT NOT NULL DEFAULT '{}',    -- JSON: channel -> delivered_at
  seen_at      TEXT                           -- read in the Alerts screen
);

CREATE TABLE candidates (                     -- discovery results (Phase 6): what was found, and the user's verdict
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES watch_items(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,                  -- canonical
  host        TEXT NOT NULL,
  title       TEXT NOT NULL,
  price_minor INTEGER,
  gtin        TEXT,
  match       TEXT NOT NULL,                  -- same | probable | different
  reasons     TEXT NOT NULL,                  -- JSON: codes, e.g. ["gtin_equal"] or ["storage_conflict:825gb/1tb"]
  status      TEXT NOT NULL,                  -- pending | accepted | rejected
  found_at    TEXT NOT NULL,
  UNIQUE (item_id, url)                       -- a rejected link is never suggested again for that item
);

CREATE TABLE host_profiles (
  host TEXT PRIMARY KEY, rung INTEGER NOT NULL,
  blocked_streak INTEGER NOT NULL DEFAULT 0, cooldown_until TEXT,   -- circuit breaker
  updated_at TEXT NOT NULL
);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

## Rules

- Timestamps are UTC ISO-8601; the UI converts. Money is integer minor units + currency, never floats.
- Observations are append-only and belong to an offer. The item's chart shows the **best price over time** (lowest fresh
  read across offers at each point), with each offer's line available on hover or toggle. An unchanged price is still stored (it proves the check ran); the chart collapses
  runs of equal values.
- **Nothing is deleted by the user's actions.** Removing an item archives it; removing a store from an item marks the offer `dropped`; buying marks it `bought` with the price paid.
  History stays, and "you saved R$ X" is computed from bought items.
- **Retention:** keep observations for 1 year, then thin older ones to one per day. Checks are kept 90 days (the item page shows
  the last 30). Delivered alerts are kept 1 year.
- **One repository per aggregate root** (`WatchItem`); observations, checks and alerts are written through it in the same
  transaction. Screens read through `queries/`, never through repositories.
- **Migrations:** embedded, forward-only, run at boot. A backup copy of the database file is taken before a migration that changes the schema.
- **Backup/export:** "Export" writes history to CSV/JSON. The database file itself can be copied while the app is closed.
- **Secrets:** the Telegram token lives in `settings`; the file is created with owner-only permissions (0600 on Linux,
  an equivalent ACL on Windows). Moving to the OS keyring is a possible later hardening (see SECURITY.md).
- The database is not committed and not shared. `.baixou-data/` is git-ignored for dev runs.
