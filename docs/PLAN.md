# Delivery plan

This file is the scope and the **state table**. Update the table whenever an item is completed.

Order of work: **a polished UI on fake data first**, then the real engine behind the same interface. The UI is what the
users see, and it can be built and judged without waiting on the stores' behaviour. The spikes run beside it.

## Current state

| Phase | Description                                  | State | Notes                                          |
| ----- | -------------------------------------------- | ----- | ---------------------------------------------- |
| -     | Design docs and GitHub repo                  | ✅    |                                                |
| 1     | Foundation and UI shell                      | ⚠️    | pnpm + Cargo workspace, Tauri shell, shadcn `base-nova` on Base UI, `theme.css` (indigo, D14), sidebar + Lista/Alertas/Configurações, theme switch; `pnpm check` green; checked in the browser (light, dark, narrow) and the desktop window opens on Linux. Gap: Windows not tried; CI not yet run on GitHub |
| 2     | UI on fake data (the polished product)       | ⚠️    | Watchlist (summary, paste-to-add with preview and goal chips, store/offline banners, filters, rows with sparkline and health), item page (stepped chart with goal line and lowest point, goals panel, 30-check health strip, mark as bought), alerts feed, settings (checks, notifications, Telegram, system, stores, diagnostics, demo scenarios), Ctrl K palette, toasts, sidebar counts. Fake gateway with 6 scenarios (`?scenario=` or Settings). 26 tests; `pnpm check` green; checked in the browser in light, dark, narrow and every scenario. Gaps: not looked at in the desktop window yet; product images are category icons until Phase 3 caches real ones |
| S     | Spikes S1–S5 (SOURCES.md), run beside 1–2    | ⚠️    | S1/S2 done (spikes.md): Kabum, Samsung at rung 1; Amazon at rung 2 with a per-store extractor; ML blocked. Gaps: S4 (ML app token), S3 (flights, Phase 6), S5 (tray/autostart) |
| 3     | Real engine: domain, SQLite, store source    | ❌    |                                                |
| 4     | Scheduler, notifications, tray, autostart    | ❌    |                                                |
| 5     | Telegram and packaging for family            | ❌    |                                                |
| 6     | Flights                                      | ❌    |                                                |

Legend: ✅ done · ⚠️ partial (describe the gap in Notes) · ❌ not started.

## First delivery scope (Phases 1–5)

Watch products by link, check them on a schedule from the user's own machine, keep price history, alert on a target price,
a percentage drop or a new low, notify by desktop notification and optionally Telegram, live in the tray, start with the
OS, Linux and Windows, pt-BR UI. **Out:** flights (Phase 6), accounts, any server, auto-update, macOS, public distribution.

## Phase 1: Foundation and UI shell

- `pnpm` + Cargo workspace, `apps/desktop` Tauri scaffold, toolchain pinned (`rust-toolchain.toml`, `.nvmrc`).
- Light quality baseline: Prettier + rustfmt, ESLint, strict tsconfig, `pnpm check`. No heavy gates.
- Tailwind 4 with one `theme.css` ([THEME.md](THEME.md)), light + dark following the OS, shadcn CLI on Base UI, the
  feature-first layout ([FRONTEND.md](FRONTEND.md)), app shell, `dev:web`. Accent colour and preset chosen and recorded in DECISIONS.md.
- **Done when:** a clean clone runs `pnpm install && pnpm dev` and opens the empty, themed shell; `pnpm dev:web` shows it in a browser.

## Phase 2: UI on fake data

The product's look and feel, complete, driven by the fake gateway (see FRONTEND.md, "Design direction").

- Watchlist with sparklines, deltas and status; add-by-pasting-a-link flow; item page with the price chart and alert rules;
  alerts feed; settings; empty, loading and error states; command palette; motion.
- Fake gateway generates believable price histories and simulates a drop alert so every state can be seen.
- **Done when:** the author can click through every screen in the browser and in the desktop window and it feels finished.

## Phase S: Spikes (parallel)

The five spikes in [SOURCES.md](SOURCES.md) with the real stores and routes the author and the brother use. Throwaway code
is fine; the output is the written finding in [spikes.md](spikes.md). S1/S2 decide how much of the fetch ladder Phase 3 builds.

## Phase 3: Real engine

- `kernel` + `watch`: `WatchItem` state machine, `CheckOutcome`, `AlertRule` policies, price sanity, use cases, Unit of Work,
  builders and in-memory fakes ([ARCHITECTURE.md](ARCHITECTURE.md)).
- `storage-sqlite`: migrations from DATA.md, the item repository, the alerts outbox, read-side queries per screen.
- `source-store`: `SourceRegistry`, JSON-LD extractor, the fetch rungs chosen by the spikes, `RateLimited` and `CircuitBreaker`.
- `scripts/fake-store`: local pages with scripted prices, blocks, CAPTCHA, missing price and redirects.
- `tauriGateway` implemented against the real commands; the fake gateway stays for tests and `dev:web`.
- Tests where logic is easy to get wrong: alert rules over price sequences, JSON-LD parsing from saved HTML fixtures.
- **Done when:** adding a real product link in the app shows its real price and starts its history.

## Phase 4: Scheduler, notifications, tray

- Tick loop, per-host gap + jitter, backoff, catch-up on start and wake, `Broken` after N failures.
- Desktop notifications, tray icon, close-to-tray, autostart.
- **Done when:** the app left in the tray records prices on its own and fires an alert; it checks overdue items after suspend/resume.

## Phase 5: Telegram and packaging

- `notify-telegram` with a guided setup and a "send test message" button.
- Installer per OS (CI artifact or local build); the brother installs it from the file and receives an alert.

## Phase 6: Flights

- Source chosen by spike S3 plus a fallback, `Flight` item kind, date-window search with a request cap, trend-based alerts, flights screen.
- **Done when:** a real route is watched for a few days and a drop alert arrives.
