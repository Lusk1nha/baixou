# Architecture

Baixou checks prices on a schedule, stores every observation locally and notifies the user when an alert rule fires.
It is a desktop app that lives in the tray. The structure mirrors the author's `ouvidinho`: a Rust core split into
bounded contexts and adapters, a thin Tauri shell, and a React frontend behind typed IPC.

## At a glance

```
┌──────────────────────────── Desktop app (single process tree) ────────────────────────────┐
│                                                                                            │
│  WebView: React + Vite                      Rust (Tauri core)                              │
│  ┌──────────────────────────┐   typed IPC   ┌────────────────────────────────────────────┐ │
│  │ features/ (UI, hooks,    │◀────────────▶│ apps/desktop/src-tauri   (thin shell)      │ │
│  │ zod, TanStack Query)     │  commands +   │   commands, DTOs, DI wiring, tray, autostart│ │
│  └──────────────────────────┘  events       │                  │                         │ │
│                                              │                  ▼                         │ │
│                                              │ crates/watch (application + domain)        │ │
│                                              │   use cases · ports · aggregate · events   │ │
│                                              │        ▲            ▲            ▲         │ │
│                                              │   adapters implement the ports             │ │
│                                              │ source-store  source-flights  storage-sqlite│ │
│                                              │ notify-telegram                            │ │
│                                              └──────┬─────────────┬─────────────┬─────────┘ │
└─────────────────────────────────────────────────────┼─────────────┼─────────────┼───────────┘
                                                      ▼             ▼             ▼
                                                 store pages    Google Flights   SQLite file
                                                 / ML API       / flight API     (app data dir)
```

Everything runs on the user's machine and uses the user's own residential IP, which is what keeps stores from
blocking it. The only outbound traffic is price lookups and the optional Telegram message.

## Principles

1. **Boundaries before features.** The domain knows nothing about Tauri, SQLite, HTTP or any store.
2. **A source is a plugin.** Stores and flight providers fail, change and get blocked; each lives behind the same port.
3. **Right-sized.** `tokio` timers and channels inside the process; no broker, no extra service.
4. **Explicit failures.** Every fallible path returns a typed `Result`. A failed check is data (stored, shown), not a crash.
5. **Polite by default.** Per-host rate limit with jitter, long intervals, no parallel hammering of one store.
6. **Light.** Idle in the tray costs almost nothing; no dependency a little code can replace.
7. **English in code and docs.**

## Repository layout

```
baixou/
├── apps/desktop/                # Tauri shell + React/Vite frontend
│   ├── src/                     #   frontend (see FRONTEND.md)
│   └── src-tauri/               #   IPC commands, DTOs, wiring, tray, autostart, capabilities
├── crates/
│   ├── kernel/                  # reusable base: ids, AppError, Money, Clock, events, cancellation
│   ├── watch/                   # bounded context: domain + application (use cases, ports)
│   ├── source-store/            # adapter: PriceSource for store pages (fetch ladder + JSON-LD, see SOURCES.md)
│   ├── source-flights/          # adapter: PriceSource for flights (Phase 7)
│   ├── storage-sqlite/          # adapter: repositories, migrations (see DATA.md)
│   └── notify-telegram/         # adapter: Notifier over the Telegram Bot API
├── scripts/                     # doctor and dev helpers
└── docs/
```

Dependencies point inward: `shell → adapters → application → domain → kernel`. Heavy or fragile dependencies
(HTTP impersonation, HTML parsing, SQLite) live in adapter crates and never reach the domain.

## Domain (`watch` context)

- **`WatchItem`** (aggregate root): what to watch plus how to alert. Kind is a sum type:
  `Product { url, store }` or `Flight { origin, destination, depart_window, return_window?, passengers }`.
  Holds its `AlertRule`s, check interval, and a status (`Active`, `Paused`, `Broken`). `Broken` means several
  consecutive checks failed, so the UI says "needs attention" instead of silently showing stale data.
- **`PriceObservation`**: `{ item_id, price: Money, availability, observed_at, source }`. Append-only.
  For flights with a date window the observation also carries the cheapest `departure_date` found.
- **`AlertRule`**: `BelowTarget(Money)`, `DropPercent { pct, window_days }` (vs the window average),
  `NewLow` (lowest price ever recorded). An alert fires on the *transition* into the condition and not on every
  check, otherwise the user gets the same message every few hours.
- **`Money`**: integer minor units + ISO currency (BRL by default).
- **Domain events**: `CheckStarted`, `PriceObserved`, `CheckFailed`, `AlertTriggered`, `ItemBroken`.

## Application

Use cases (`VerbNoun`, one `execute`): `AddWatchItem`, `UpdateWatchItem`, `RemoveWatchItem`, `PauseItem`,
`CheckItem` (one check: fetch → store → evaluate rules → notify), `RunDueChecks` (what the scheduler calls),
`GetPriceHistory`, `ListItems`, `GetSettings`, `UpdateSettings`, `TestNotification`.

Ports (traits): `PriceSource`, `WatchRepository`, `ObservationRepository`, `Notifier`, `SettingsStore`,
`EventPublisher`, `Clock`. Each has an in-memory fake for tests. `PriceSource::supports(&WatchKind) -> bool` lets the
composition root route an item to the right adapter.

## Scheduling

```
tick (every minute) ─▶ RunDueChecks ─▶ items where next_check_at <= now
                            │              ordered by next_check_at, grouped by host
                            ▼
                    per-host limiter (min gap + jitter) ─▶ CheckItem ─▶ PriceSource
```

- A single `tokio` task owns the loop. Concurrency across *different* hosts is allowed (small, default 3);
  requests to the *same* host are serialised with a minimum gap plus random jitter.
- Each item has its own interval (default 6 h for products, 12 h for flights) and `next_check_at` is persisted.
- **Catch-up:** on app start and on wake from suspend, items past due are checked right away. The persisted
  `next_check_at` is what makes a closed laptop lid harmless: nothing is lost except the time the machine was off.
- Failures back off exponentially per item (`next_check_at` moves out); after N consecutive failures the item is `Broken`.
- The tray keeps the process alive. Closing the window hides it; "Quit" in the tray menu stops the scheduler.
  On GNOME/Wayland the tray needs the AppIndicator extension, so the fallback is a minimised window.

## Error model

`kernel::AppError { code, message, details? }` with stable string codes (`source.blocked`, `source.price_not_found`,
`source.timeout`, `notify.telegram_unauthorized`, …). Domain/application errors are enums (`thiserror`); the shell
maps them to `AppError` once. The frontend maps codes to pt-BR messages. A failed check stores the **code**, never
raw adapter text or page content.

## Observability

`tracing` with a span per check (`item_id`, `host`, `attempt`). Console in dev; rotating file in the data directory
in production. Logs carry hosts, never full URLs with query strings, never tokens. No telemetry leaves the machine.

## Planned evolution (do not build now, do not block)

1. More notifiers (email, ntfy) behind `Notifier`.
2. A headless mode (`baixou-daemon`) reusing `watch`, for an always-on machine such as a home server.
3. Import of wishlists (links pasted in bulk).
