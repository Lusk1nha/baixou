# Architecture

Baixou checks prices on a schedule, stores every check locally and notifies the user when a goal is met. It is a desktop
app that lives in the tray: a **Rust core** (the "backend") inside the Tauri process, a React frontend behind typed IPC, and
one SQLite file. No server.

The shape comes from two sibling projects: the crate split and the Tauri shell from `ouvidinho`, and the backend patterns from
`leadpulse` (layers per context, ports with fakes, discriminated results from gateways, strategy + registry, decorators,
transactional outbox, read-side queries, never deleting). Each pattern below is here because it solves a concrete problem
in this app; the table at the end says which.

## At a glance

```
┌──────────────────────────────── Desktop app (one process) ─────────────────────────────────┐
│                                                                                             │
│  WebView: React + Vite                       Rust core                                      │
│  ┌──────────────────────────┐   typed IPC   ┌─────────────────────────────────────────────┐ │
│  │ features/ (screens,      │◀─────────────▶│ apps/desktop/src-tauri   (thin shell)       │ │
│  │ queries, TanStack Query) │  commands +   │   commands, DTOs, wiring, tray, autostart,  │ │
│  └──────────────────────────┘  events       │   desktop notifier                          │ │
│                                              │                  │                          │ │
│                                              │                  ▼                          │ │
│                                              │ crates/watch   domain + application         │ │
│                                              │   WatchItem · rules · health · use cases    │ │
│                                              │   ports: repositories, PriceSource,         │ │
│                                              │          Notifier, Clock                    │ │
│                                              │        ▲              ▲             ▲       │ │
│                                              │ source-store  storage-sqlite  notify-telegram │
│                                              │ judge-llm (optional AI judge)               │ │
│                                              │ (source-flights)  (repos + read queries)    │ │
│                                              │                                             │ │
│                                              │ background: scheduler task · notifier task  │ │
│                                              └──────┬──────────────┬──────────────┬────────┘ │
└─────────────────────────────────────────────────────┼──────────────┼──────────────┼──────────┘
                                                      ▼              ▼              ▼
                                               store pages /    SQLite file    api.telegram.org
                                               ML API / flights (app data dir)
```

Everything runs on the user's machine and uses the user's residential IP, which is what keeps most stores from blocking it.

## Principles

1. **Boundaries before features.** The domain knows nothing about Tauri, SQLite, HTTP or any store.
2. **A source is a plugin.** Stores and flight providers fail, change and get blocked; each lives behind the same port and is
   picked by a registry.
3. **Expected outcomes are values, not errors.** "Blocked", "out of stock" and "price not found" are normal results of a check,
   stored and shown. Only bugs and broken infrastructure are errors.
4. **No alert lost, none sent twice.** An alert is written in the same transaction as the price that triggered it, then
   delivered by a separate task that marks it sent (outbox).
5. **Every external thing has a fake.** The whole app runs with no network: fake sources, a local fake store server, fake notifier.
6. **Never delete history.** Items are archived or marked bought, never removed; their prices stay.
7. **Polite by default.** Per-host gap + jitter, a circuit breaker per host, long intervals.
8. **Transport-agnostic core.** Today the shell calls use cases over Tauri IPC; a headless daemon or an HTTP server could call the
   same use cases later without touching `watch`.
9. **Right-sized.** `tokio` tasks and channels in one process; no broker, no queue library.
10. **English in code and docs, pt-BR on screen.**

## Repository layout

```
baixou/
├── apps/desktop/                # Tauri shell + React/Vite frontend
│   ├── src/                     #   frontend (FRONTEND.md)
│   └── src-tauri/               #   commands, DTOs, composition root, tray, autostart, desktop notifier
├── crates/
│   ├── kernel/                  # ids (uuidv7), AppError, Money, Clock, EventPublisher, cancellation
│   ├── watch/                   # bounded context: domain + application (below)
│   ├── source-store/            # PriceSource for stores: fetchers/ (one per rung), stores/ (one adapter per store + registry), page pipeline
│   ├── source-flights/          # FlightSource over Google Flights (Phase 7, S3)
│   ├── storage-sqlite/          # Storage + UnitOfWork (repository), read-side queries, migrations (DATA.md)
│   ├── notify-telegram/         # Notifier over the Telegram Bot API
│   └── judge-llm/               # MatchJudge over any OpenAI-compatible chat endpoint (Ollama first, D22)
├── scripts/                     # doctor, fake-store (local server with scripted store pages)
└── docs/
```

Dependencies point inward: `shell → adapters → application → domain → kernel`. Heavy or fragile dependencies (HTTP
impersonation, HTML parsing, SQLite) live in adapter crates and never reach `watch`.

## Inside the `watch` crate

```
crates/watch/src/
├── domain/
│   ├── item.rs          # WatchItem aggregate: lifecycle, record_outcome(), goals, best price; factory new_product
│   ├── offer.rs         # Offer entity: per-offer sanity, failures, Broken ⇄ Active, backoff; factory new
│   ├── host.rs          # HostProfile: learned rung and circuit-breaker states
│   ├── identity.rs      # ProductIdentity, GTIN validation
│   ├── link.rs          # ProductLink: http(s) only, canonical URL (tracking params out, Amazon → /dp/<ASIN>)
│   ├── outcome.rs       # CheckOutcome (the discriminated result of a check), Listing
│   ├── health.rs        # health derived from recent checks (healthy, stale, blocked, …)
│   ├── rules.rs         # AlertRule policies (one enum variant each) + PriceWindow
│   ├── matching.rs      # same-product policy: queries, identifiers, attribute vetoes, score (Phase 6)
│   └── ports.rs         # PriceSource, Storage + UnitOfWork
├── application/
│   ├── mod.rs           # the Watch facade (dependency injection of the ports)
│   ├── use_cases/       # one module per use case: preview_link, add_item, check_item, item_lifecycle, update_rules, …
│   ├── ladder.rs        # fetch ladder: learned rung, one rung up per Blocked, skip an open breaker
│   └── polite.rs        # Polite: per-host gap + jitter decorator around any PriceSource
├── testing.rs           # FakeSource (scripted outcomes per URL and rung), behind the `testing` feature
└── lib.rs               # facade: use cases, ports and the domain types adapters need
```

The shell and adapters only use what `lib.rs` exports. A second context (for example `flights` if it grows apart from `watch`)
would talk to `watch` through that facade or through events, never through its `domain` module.

## Domain

- **`WatchItem`** (aggregate root) is **the product the user wants**, not a link (D15). A
  `ProductIdentity` holds the name and whatever identifiers the pages gave: validated GTIN/EAN, brand, MPN (model code), key
  attributes (SOURCES.md, "Same product, other stores"). The item holds its rules, its **offers** and a state machine:

  ```
  Active ⇄ Paused
  Active | Paused → Archived                    (kept, hidden)
  Active | Paused → Bought { price_paid, at, offer }
  ```

- **`Offer`** (entity inside `WatchItem`) is **one place the price is read**: a store link. It is the unit that gets checked: interval, `next_check_at`, consecutive-failure counter and its own states:

  ```
  Active → Broken (N consecutive failures) → Active (next good read)
  Active | Broken → Dropped                     (kept with its history, no longer checked)
  ```

  An item starts with the one offer from the pasted link. The item is "needs attention" only when **every** active offer is
  broken; one store failing while another reads fine is a per-offer detail, not an item problem.

  Invalid transitions are domain errors. `record_outcome(offer_id, outcome, now)` is the only way a check changes an item: it
  updates that offer's counters, status and next check time (interval or backoff), recomputes the best price and returns what to persist (the check, the observation, the alerts that fired).

- **Best price.** The item's current price is the lowest **fresh** read among its active offers (fresh = the offer is Healthy,
  see `ItemHealth`). A stale offer never sets the best price, so an old low price from a store we can no longer read cannot
  fire an alert. The best price remembers which offer it came from; the UI shows "R$ 4.289 na Kabum · em 3 lojas".
  A **dropped** offer stops counting everywhere (lowest price, goals' history, chart), since it may have been the wrong
  product; its reads stay stored. `AddOffer` reads the link first and adds the offer with that read in one transaction.

- **`CheckOutcome`** (what a source returns, see [SOURCES.md](SOURCES.md#check-outcomes-and-item-health)):
  `Read { price, availability, detail }`, `OutOfStock`, `Blocked { signal }`, `PriceNotFound`, `Gone`, `Network`.
  The use case adds `Suspicious` when the sanity policy rejects a read.
- **`ItemHealth`** is derived, not stored: per offer from its last good read and recent outcomes (healthy, stale, blocked,
  price not found, gone, out of stock, paused), and for the item from its offers. The UI shows it through one presenter.
- **`AlertRule`** policies evaluate the item's **best price**, not one offer, so "below R$ 4.000" fires wherever it happens.
  One struct each, implementing `fn evaluate(&self, history: &PriceWindow, current: &Observation) -> bool`:
  `BelowTarget(Money)`, `DropPercent { pct, window_days }`, `NewLow`, `BackInStock`; every rule has an optional
  `min_change` to ignore noise. A rule fires on the **transition** into its condition (`armed` flag), not on every check.
  `NewLow` is the exception (D19): it fires again each time the price goes at least 1% below the last new low it alerted on.
  A new rule is one new struct.
- **Price sanity policy:** a read that moves more than ~40% from that **offer's** last good price is `Suspicious`: no alert,
  quick re-check; two matching reads confirm it.
- **`Money`**: integer minor units + ISO currency. Never floats.

## Application

Use cases are methods on the `Watch` facade (one method each; the names below are the use cases): `AddItem` (runs a first check before saving), `PreviewLink`, `UpdateItem`, `PauseItem`,
`ResumeItem`, `ArchiveItem`, `MarkBought`, `AddOffer` (paste another store's link into an item), `DropOffer`, `CheckOffer`,
`RunDueChecks`, `DeliverAlerts`, `GetSettings`, `UpdateSettings`, `TestNotification`. Discovery (Phase 6) adds `FindOffers`
(searches the stores the item is not in, best query first, saves candidates with their verdicts), `AcceptCandidate` (reads
the page and adds the offer, like a pasted link), `RejectCandidate` and `SearchDue` (the weekly re-search, one item per
scheduler tick). Screens read through queries (below), not use cases.

**`CheckOffer`, step by step:**

1. Load the item that owns the offer; pick the source from the registry by the offer's host.
2. Fetch **outside** any transaction (network can take seconds; the database is never locked while waiting).
3. Apply the sanity policy.
4. In **one transaction**: insert the check row; insert the observation if there was a read; `item.record_outcome()`;
   evaluate rules on the new best price; insert one `alert` row per rule that fired (`delivered_at` empty); save the item.
5. After commit: publish events (`EventSink`) to the UI and wake the notifier task.

**Unit of Work.** `Storage::begin()` opens a SQLite transaction (`BEGIN IMMEDIATE`) and returns a `UnitOfWork` exposing the
item repository and what is written with it (checks, observations, alerts, host profiles); dropping it without `commit()`
rolls back. Use cases only touch the database through it, and always close it before any network call **and before
asking any other port**, even a cheap one (`search_hosts`): an adapter may read storage itself (the Pelando switch reads
Settings), the connection lock is not reentrant, and the v0.2.0 draft froze right after adding an item. One repository per
aggregate root, no `find_all`. Use-case tests run on an in-memory SQLite (`storage-sqlite/tests`) with `FakeSource`.

**Outbox for alerts.** `DeliverAlerts` (run by the notifier task) reads undelivered alerts, sends them through every enabled
`Notifier` (desktop, Telegram), and records delivery per channel. Retries with backoff; a crash or a closed laptop only delays
delivery. Delivery is idempotent by alert id.

## Sources: registry and decorators

- **Stores (Strategy + Registry):** inside `source-store`, a `StoreAdapter` per store (`Amazon`, `MercadoLivre`, and
  `JsonLdStore` entries for Kabum, Samsung and the rest, plus a catch-all) is picked by host from the `StoreRegistry`, which
  also names the store for the UI. The page pipeline (`page.rs`) handles status, redirects and generic bot challenges, then
  asks the store's adapter.
- **Fetchers (Strategy):** one `Fetcher` per rung, in order: `PlainFetcher`, `ChromeFetcher`. The use case picks the rung.
- **`SourceRegistry`** (across sources, **not built yet**): chooses between `source-store`, the Mercado Livre API and flight
  providers once a second source exists.
- **Anti-corruption:** a store's HTML, JSON-LD or API payload never leaves the adapter; it is translated to a `CheckOutcome`.
- **Discovery (Phase 6, D21):** searching is part of the `PriceSource` port (`search_hosts`, `search(host, &SearchQuery,
  rung) -> SearchOutcome`, a list of candidates or a discriminated failure, like `CheckOutcome`). Each `StoreAdapter`
  says whether and how its store is searched (`search_host`, `search_url` per query kind, `search_results`): Amazon by
  EAN or title, Kabum by model code or title, VTEX stores by EAN (spike S6). The call goes through the same `Polite`
  slot and respects the circuit breaker, so searching never gets more aggressive than checking. Matching is a pure
  domain policy in `watch` (`domain/matching.rs`), tested on the S6 candidates. `MatchJudge`, the optional AI port (D16,
  D22), is asked by `FindOffers` about `Probable` candidates only, and its `Opinion` (`same | variant | different` and a
  pt-BR line) is saved beside the verdict, never replacing it; a link judged once is not asked again. The adapter is
  `judge-llm` (an OpenAI-compatible `/chat/completions` client over `wreq`); the shell's `SavedJudge` reads the setup
  from `settings` on every question, so it answers `None` while the judge is off.
- **Politeness and the ladder:**
  - `Polite` (decorator): one request at a time per host, at least 8 s apart plus 0–4 s of jitter.
  - **Fetch ladder:** the use case fetches at the host's learned rung (`host_profiles.rung`) and moves one rung up on
    `Blocked`, remembering the rung that answered.
  - **Circuit breaker:** 3 `Blocked` in a row from one host, across items, close it for 6 h (`host_profiles.cooldown_until`);
    checks of that host are skipped, not counted as failures, and the UI shows one store-level banner instead of N item
    errors. "Pause store" sets 24 h; "Try with browser" clears it and moves the host one rung up. Kept in the database so a
    restart does not reopen a blocked store.
  - `Fallback`: an ordered list of sources (for flights: Google Flights, then Travelpayouts); the next is tried on
    `Blocked`/`PriceNotFound`, and the observation records which one answered.

## Read side (light CQRS)

Commands go through aggregates and repositories. **Screens never hydrate aggregates:** `storage-sqlite/src/queries/` has one query
per screen returning the DTO the screen needs (`watchlist`, `item_detail`, `alerts_feed`, `store_health`). The watchlist query
returns best price (and its store), offer count, change, sparkline points and health for all items in one SQL round trip.

- **`FlightWatch`** (aggregate root, Phase 7, D23) is a route over a window of departure dates: origin and destination as
  typed, `window_start..window_end` (at most 7 dates), trip length (`None` for one way), a leave-after time, adults, and
  `Active → Archived`. A check is one `FlightSource::search_flight` per date (`FlightQuery`), each answered by a
  `FlightOutcome` (`Fares { fares, verdict } | NotFound | Blocked | Network`); `best_fare` applies the time filter and
  `pick_day` chooses the earliest date within 3% of the cheapest. Use cases: `AddFlight` (saved at once; the shell runs
  the first check in the background), `CheckFlight` (a block stops the window; all-network records nothing and retries
  in an hour; a chosen price at least 1% under every earlier check's writes a `new_low` alert in the same
  transaction, into `flight_alerts`), `CheckDueFlight` (one per scheduler tick, every 12 h), `ArchiveFlight`. The adapter is `source-flights`
  (`GoogleFlights`, rung 1, accessibility labels, S3), behind `Polite` with one slot for every flight search.

## Background execution

Two tokio tasks started by the shell (`apps/desktop/src-tauri/src/background/`):

```
scheduler (every minute, or woken)
  ├─▶ CheckDueFlight (online only): the most overdue flight watch, one per tick (a window is up to 7 searches)
  ├─▶ SearchDue (online only): the active item searched longest ago, if a week has passed (one per tick)
  └─▶ RunDueChecks: offers of active items with next_check_at <= now, most overdue first, alternating stores
        └─▶ one offer at a time: breaker → ladder → Polite → fetch (no transaction open)
              ├─▶ Network? ask the NetworkProbe: offline → stop the run, record nothing
              └─▶ tx: check + observation + item + alerts (outbox) ─▶ commit ─▶ EventSink
                                                                        ├─▶ UI: `watch://changed` → refresh
                                                                        └─▶ wake the notifier
notifier (when woken, or every minute)
  └─▶ DeliverAlerts per enabled channel (desktop if on; Telegram once its setup found a chat)
        ├─▶ quiet hours (22:00–08:00 local, if on): hold
        ├─▶ alerts older than a day: not pushed (they stay in the feed)
        ├─▶ one notification per item per check, the most important goal first
        └─▶ send, then mark delivered for that channel (retry next round on failure)
```

- **State lives in the database** (`next_check_at`, `alerts.delivered`), so a restart or a suspend loses nothing: the first
  tick after start or wake finds whatever became due meanwhile and checks it once (catch-up), not once per missed interval.
- **Connectivity probe** (`source-store::TcpProbe`): a TCP connection to 1.1.1.1:443 or 8.8.8.8:443, nothing sent. Asked only
  when a store did not answer. A recorded `Network` outcome therefore always means "store down while online" and counts.
- One check at a time, interleaving stores; the per-host gap is paid only when one store dominates the list.
- **Observer:** `Watch` publishes `WatchEvent`s through the `EventSink` port after each commit; the shell's `TauriEvents`
  forwards them to the webview and wakes the notifier.
- Closing the window hides it (Settings → close to tray); the tray menu has three disabled lines (what needs attention, the clock time of the last check, the clock time of the next one), then the week's three biggest falls when there are any (the weekly summary's rule: healthy reads only, ranked by percent; the menu is rebuilt only when a line changes), "Checar agora" (every item, one after the other, through the usual per-store gap), "Abrir o Baixou" and "Sair"; the icon gets a red dot while something needs attention (`icons/tray.png`, `tray-attention.png`, embedded with the `image-png` feature). Quit stops both
  tasks and waits up to 25 s for the current check. A second launch focuses the running one (single instance). Started by
  the OS at login (`--hidden`), the app stays in the tray. Autostart is read from and written to the OS
  (tauri-plugin-autostart), never assumed.
- On GNOME/Wayland the tray needs the AppIndicator extension; indicators there ignore clicks, so everything is in the menu.
  The tooltip counts items that need attention.

- **Telegram** (`notify-telegram`): a tiny Bot API client over `wreq` (`getMe`, `getUpdates`, `sendMessage`, plain
  text with the store link) and the `TelegramNotifier`. Setup is two steps: the pasted token must answer `getMe`; after the
  person writes to the bot, `getUpdates` finds the chat, so nobody types a chat id (D20). The token is in every request
  path, so transport errors are never formatted; failures leave the crate as `notify.telegram_*` codes only.

## Error model

- `watch` returns typed errors (`thiserror` enums) with stable `snake_case` codes (`item.invalid_transition`,
  `link.unsupported_scheme`, `notify.telegram_unauthorized`). The shell maps them once to `AppError { code, message, details? }`;
  the frontend maps codes to pt-BR text.
- Check outcomes are not errors (principle 3). Raw adapter text never reaches the database or the UI, only the code.

## Observability

- `tracing`: one event per check (`item_id`, `host`, `rung`, `outcome`, `duration_ms`, `alerts`), per preview, per rung climb
  and per failed command; `debug` adds one per HTTP fetch. Console plus a daily file in `<data dir>/logs` (7 kept), set up in
  the shell (`logs.rs`). No tokens, no query strings, no page content in logs. No telemetry.
- **Diagnostics in Settings:** scheduler last tick and next run, pending alerts, database size, and per store: success rate over
  7 days, current rung, circuit breaker state. This is how a person answers "is it working?" without logs.

## Performance budgets

| Path                        | Budget                   |
| --------------------------- | ------------------------ |
| App idle in the tray        | < 150 MB RAM, ~0% CPU    |
| Cold start to watchlist     | < 1.5 s                  |
| Watchlist query (200 items) | < 50 ms                  |
| One store check (rungs 1–2) | < 5 s, hard timeout 20 s |

Index, cache or denormalisation only after measuring.

## Patterns in use

Each pattern is here because it solves a problem this app has; the right column says which.

| Pattern                    | Where                                                                      | Problem it solves                                          |
| -------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Hexagonal (ports/adapters) | ports in `watch/domain/ports.rs`; adapters `storage-sqlite`, `source-store`, `notify-telegram`, `judge-llm`, the shell's `DesktopNotifier` | Domain free of SQL, HTTP, Tauri; every port has a fake     |
| Facade                     | `Watch` (`watch/application/mod.rs`)                                        | One entry point for the shell; use cases stay one per file |
| Aggregate + entity         | `WatchItem` owns its `Offer`s and `AlertRule`s                              | Status changes from one place; invalid moves are errors    |
| State machine              | `ItemStatus`, `OfferStatus`, `HostProfile` (breaker closed/open)            | Each transition is a tested method, not scattered `if`s    |
| Factory method             | `WatchItem::new_product`, `Offer::new`, `HostProfile::new`, `StoreSource::new` | Creation rules live with the type, not in the use case  |
| Value object               | `Money`, `ProductLink`, `ProductIdentity`, `PriceWindow`                    | Validation once (http only, valid GTIN, minor units)       |
| Discriminated result       | `PriceSource::fetch → CheckOutcome`                                         | Blocked or out of stock are data to show, not exceptions   |
| Strategy + registry        | `StoreAdapter` + `StoreRegistry` (Amazon, Mercado Livre, JSON-LD stores)    | New store = one adapter or one registry line               |
| Strategy (ordered)         | `Fetcher` per rung: `PlainFetcher`, `ChromeFetcher` (the fetch ladder)      | Rung 3 (webview) = one more `Fetcher`                      |
| Decorator                  | `Polite` (per-host gap + jitter), `Fallback` (Phase 7)                      | Politeness and fallback without bloating adapters          |
| Policy                     | `Policy` variants of `AlertRule`, price sanity in `Offer`                   | New goal type = one variant; rules testable alone          |
| Anti-corruption layer      | `source-store/src/page.rs` + adapters                                       | Store payloads never leak into the domain                  |
| Unit of Work + outbox      | `Storage::begin` → `UnitOfWork`; `alerts.delivered`                         | One short transaction per check; no alert lost or repeated |
| Repository                 | `UnitOfWork::item` / `save_item` (one per aggregate root)                   | Aggregates load and save whole, no `find_all`              |
| Read-side queries (CQRS)   | `storage-sqlite/src/queries.rs`                                             | Fast screens; aggregates stay about rules                  |
| Dependency injection       | `apps/desktop/src-tauri/src/lib.rs` (`compose`), Tauri managed `AppState`   | One instance of each adapter without a Singleton           |
| Observer                   | `EventSink` + `WatchEvent` → `TauriEvents` (UI, notifier); `subscribe` on the frontend port | Background checks refresh screens and wake delivery |
| Fakes for every port       | `watch::testing::FakeSource`, in-memory SQLite, fake gateway, `fake-store`  | Whole app runs and is tested without network               |

## Planned evolution (do not build now, do not block)

1. `baixou-daemon`: the same use cases in a headless process for an always-on machine; the desktop app becomes a client.
2. More notifiers (email, ntfy) behind `Notifier`.
3. Bulk import of wishlists.
