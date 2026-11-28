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
`0002_offer_store_name.sql`: the store's display name on each offer, from the store registry; `0003_candidates.sql`,
`0004_candidate_opinion.sql`, `0005_flights.sql` and `0006_flight_alerts.sql`, below):
`watch_items`, `offers` (one per store link, the unit that gets checked; `manual = 1` when the user types the price and nothing is read, observations and checks then have `source = 'manual'`), `alert_rules`, `observations`, `checks`, `alerts`
(the outbox), `host_profiles` (rung + circuit breaker), `settings` and `item_images` (migration 0008: one downloaded product picture per item, a cache and not history, emptied from Settings; empty `bytes` means a failed try). A backup (Settings → Sistema) is `VACUUM INTO` of the whole file minus `telegram.*` and `judge.key`; a restore copies every table of the (migrated) backup over this one in one transaction and keeps those secrets (`crates/storage-sqlite/src/backup.rs`). Times are **unix milliseconds (UTC) in `INTEGER`
columns**; the shell turns them into ISO-8601 for the UI. Observations and checks carry `offer_id` and a denormalised
`item_id`; an observation stores `price_minor` by the "Which price" rule (SOURCES.md) and `list_minor` when the page shows a
card/list price. There is no `available` column: back-in-stock comes from the checks' outcomes.

`0003_candidates.sql` (Phase 6) adds `candidates`, what searches in other stores found for each item: URL, store, title,
price, seller, the policy's verdict (`same | probable | different`) with its reason codes, and the user's (`pending |
accepted | rejected`), unique per item and URL so a rejected link is never suggested again; and `watch_items.searched_at`
for the weekly re-search. `0004_candidate_opinion.sql` adds the optional AI judge's `opinion` (`same | variant |
different`) and `opinion_reason` (one pt-BR line) to a probable candidate; a link already judged for the item is never
asked again. The judge's endpoint, model and key live in `settings` (`judge.*`), like the Telegram token.

`0005_flights.sql` (Phase 7) adds `flight_watches` (the route, window, trip length, leave-after time, adults, `active |
archived`, `next_check_at`) and `flight_fares`, one row per date searched in a check (the rows of a check share
`checked_at`): the outcome, the cheapest fare passing the filters (price, airline, stops, times) and Google's verdict. The
flights screen reads the last check as the window and every check's chosen price as the history. `0006_flight_alerts.sql`
adds `flight_alerts`, the flights' outbox (a sibling of `alerts`, whose `item_id` must reference `watch_items`): the
notifier and the alerts feed read both, and delivery and "seen" update both.

## Rules

- Timestamps are unix milliseconds (UTC); the shell sends ISO-8601 and the UI converts. Money is integer minor units + currency, never floats.
- Observations are append-only and belong to an offer. The item's chart shows the **best price over time** (lowest fresh
  read across offers at each point), with each offer's line available on hover or toggle. An unchanged price is still stored (it proves the check ran); the chart collapses
  runs of equal values.
- **Nothing is deleted by the user's actions.** Removing an item archives it; removing a store from an item marks the offer `dropped` (its observations stay, but no longer count toward the item's lowest price, goals or chart); buying marks it `bought` with the price paid.
  History stays, and "you saved R$ X" is computed from bought items.
- **Retention:** keep observations for 1 year, then thin older ones to one per day. Checks are kept 90 days (the item page shows
  the last 30). Delivered alerts are kept 1 year.
- **One repository per aggregate root** (`WatchItem`); observations, checks and alerts are written through it in the same
  transaction. Screens read through `queries/`, never through repositories.
- **Migrations:** embedded, forward-only, run at boot (`PRAGMA user_version`); an applied migration is never edited. Before
  migrating an existing database, a copy is written next to it (`baixou.before-vN.sqlite`, `VACUUM INTO`), owner-only like the database.
- **Backup/export:** "Export" writes history to CSV/JSON. The database file itself can be copied while the app is closed.
- **Secrets:** the Telegram token lives in `settings` (keys `telegram.token`, `telegram.bot`, `telegram.chat_id`,
  `telegram.chat`; disconnecting removes them, they are settings, not history); the file is created with owner-only permissions (0600 on Linux,
  an equivalent ACL on Windows). Moving to the OS keyring is a possible later hardening (see SECURITY.md).
- The database is not committed and not shared. `.baixou-data/` is git-ignored for dev runs.
