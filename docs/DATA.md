# Data

One embedded **SQLite** file in the app data directory, accessed only through repository ports. No external
database, no sync between users: each person's install is independent.

## What is stored

| Data                                 | Sensitivity                                                             | Table                                  |
| ------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------- |
| What the user watches                | Medium (reveals interests, plans, trips)                                | `watch_items`, `offers`, `alert_rules` |
| Candidates found in other stores     | Low                                                                     | `candidates`                           |
| Price history                        | Low                                                                     | `observations`                         |
| Every check (outcome, timing)        | Low                                                                     | `checks`                               |
| Alerts (outbox)                      | Low                                                                     | `alerts`                               |
| Per-host fetch rung, circuit breaker | Low                                                                     | `host_profiles`                        |
| Settings, Telegram token, AI key     | **High** (the token can send messages as the bot; the key spends money) | `settings`                             |

## Schema

The schema is [`crates/storage-sqlite/migrations/`](../crates/storage-sqlite/migrations/) (`0001_init.sql`, then
`0002_offer_store_name.sql`: the store's display name on each offer, from the store registry):
`watch_items`, `offers` (one per store link, the unit that gets checked), `alert_rules`, `observations`, `checks`, `alerts`
(the outbox), `host_profiles` (rung + circuit breaker) and `settings`. Times are **unix milliseconds (UTC) in `INTEGER`
columns**; the shell turns them into ISO-8601 for the UI. Observations and checks carry `offer_id` and a denormalised
`item_id`; an observation stores `price_minor` by the "Which price" rule (SOURCES.md) and `list_minor` when the page shows a
card/list price. There is no `available` column: back-in-stock comes from the checks' outcomes.

Phase 6 adds, in a new migration:

```sql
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
```

## Rules

- Timestamps are unix milliseconds (UTC); the shell sends ISO-8601 and the UI converts. Money is integer minor units + currency, never floats.
- Observations are append-only and belong to an offer. The item's chart shows the **best price over time** (lowest fresh
  read across offers at each point), with each offer's line available on hover or toggle. An unchanged price is still stored (it proves the check ran); the chart collapses
  runs of equal values.
- **Nothing is deleted by the user's actions.** Removing an item archives it; removing a store from an item marks the offer `dropped`; buying marks it `bought` with the price paid.
  History stays, and "you saved R$ X" is computed from bought items.
- **Retention:** keep observations for 1 year, then thin older ones to one per day. Checks are kept 90 days (the item page shows
  the last 30). Delivered alerts are kept 1 year.
- **One repository per aggregate root** (`WatchItem`); observations, checks and alerts are written through it in the same
  transaction. Screens read through `queries/`, never through repositories.
- **Migrations:** embedded, forward-only, run at boot (`PRAGMA user_version`); an applied migration is never edited. Before
  migrating an existing database, a copy is written next to it (`baixou.before-vN.sqlite`, `VACUUM INTO`), owner-only like the database.
- **Backup/export:** "Export" writes history to CSV/JSON. The database file itself can be copied while the app is closed.
- **Secrets:** the Telegram token lives in `settings`; the file is created with owner-only permissions (0600 on Linux,
  an equivalent ACL on Windows). Moving to the OS keyring is a possible later hardening (see SECURITY.md).
- The database is not committed and not shared. `.baixou-data/` is git-ignored for dev runs.
