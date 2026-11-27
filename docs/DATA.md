# Data

One embedded **SQLite** file in the app data directory, accessed only through repository ports. No external
database, no sync between users: each person's install is independent.

## What is stored

| Data                 | Sensitivity | Table                |
| -------------------- | ----------- | -------------------- |
| What the user watches | Medium (reveals interests, plans, trips) | `watch_items`, `alert_rules` |
| Price history        | Low         | `observations`       |
| Failed checks        | Low         | `check_failures`     |
| Per-host fetch rung  | Low         | `host_profiles`      |
| Settings, Telegram token | **High** (the token can send messages as the bot) | `settings` |

## Schema (first migration, indicative)

```sql
CREATE TABLE watch_items (
  id               TEXT PRIMARY KEY,          -- uuidv7
  kind             TEXT NOT NULL,             -- 'product' | 'flight'
  name             TEXT NOT NULL,
  spec             TEXT NOT NULL,             -- JSON: url+store, or origin/destination/windows/pax
  status           TEXT NOT NULL,             -- active | paused | broken
  interval_minutes INTEGER NOT NULL,
  next_check_at    TEXT NOT NULL,             -- UTC, ISO-8601
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL
);

CREATE TABLE alert_rules (
  id       TEXT PRIMARY KEY,
  item_id  TEXT NOT NULL REFERENCES watch_items(id) ON DELETE CASCADE,
  rule     TEXT NOT NULL,                     -- JSON: below_target | drop_percent | new_low
  armed    INTEGER NOT NULL DEFAULT 1         -- 0 while the condition already holds (fire on transition only)
);

CREATE TABLE observations (
  id          TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES watch_items(id) ON DELETE CASCADE,
  price_minor INTEGER NOT NULL,
  currency    TEXT NOT NULL,
  available   INTEGER NOT NULL,
  detail      TEXT,                           -- JSON: e.g. cheapest departure date for a flight window
  source      TEXT NOT NULL,                  -- which adapter answered
  observed_at TEXT NOT NULL
);
CREATE INDEX observations_item_time ON observations(item_id, observed_at);

CREATE TABLE check_failures (
  id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES watch_items(id) ON DELETE CASCADE,
  code TEXT NOT NULL, occurred_at TEXT NOT NULL      -- stable error code, never page content
);

CREATE TABLE host_profiles (host TEXT PRIMARY KEY, rung INTEGER NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

## Rules

- Timestamps are UTC ISO-8601; the UI converts. Money is integer minor units + currency, never floats.
- Observations are append-only. An unchanged price is still stored (it proves the check ran); the chart collapses
  runs of equal values.
- **Retention:** keep everything for 1 year, then thin observations older than that to one per day. Failures are kept 30 days.
- **Migrations:** embedded, forward-only, run at boot. A backup copy of the database file is taken before a migration that changes the schema.
- **Backup/export:** "Export" writes history to CSV/JSON. The database file itself can be copied while the app is closed.
- **Secrets:** the Telegram token lives in `settings`; the file is created with owner-only permissions (0600 on Linux,
  an equivalent ACL on Windows). Moving to the OS keyring is a possible later hardening (see SECURITY.md).
- The database is not committed and not shared. `.baixou-data/` is git-ignored for dev runs.
