# Delivery plan

This file is the scope and the **state table**. Update the table whenever an item is completed.

## Current state

| Phase | Description                      | State | Notes                                                |
| ----- | -------------------------------- | ----- | ---------------------------------------------------- |
| -     | Design docs and GitHub repo      | ✅    | This commit                                          |
| 0     | Spikes S1–S5 (SOURCES.md)        | ❌    | Decide what is feasible before building the rest     |
| 1     | Foundation                       | ❌    |                                                      |
| 2     | Core and domain                  | ❌    |                                                      |
| 3     | Store source + storage, one check end to end | ❌ |                                                  |
| 4     | Scheduler, notifications, tray   | ❌    |                                                      |
| 5     | UI                               | ❌    |                                                      |
| 6     | Telegram and packaging for family | ❌   |                                                      |
| 7     | Flights                          | ❌    |                                                      |

Legend: ✅ done · ⚠️ partial (describe the gap in Notes) · ❌ not started.

## First delivery scope (Phases 0–6)

Watch products by link, check them on a schedule from the user's own machine, keep price history, alert on a target
price, a percentage drop or a new low, notify by desktop notification and optionally Telegram, live in the tray, start
with the OS, Linux and Windows, pt-BR UI. **Out:** flights (Phase 7), accounts, any server, auto-update, macOS,
public distribution.

## Phase 0: Spikes

Run the five spikes in [SOURCES.md](SOURCES.md) with the real stores and routes the author and the brother use.
Throwaway code is fine; the output is the written finding. Spike S1 and S2 decide how much of the fetch ladder Phase 3 builds.
**Done when:** the table in SOURCES.md has a result for every spike, and this plan is adjusted to match.

## Phase 1: Foundation

- Monorepo: pnpm workspaces + Cargo workspace, `apps/desktop` Tauri scaffold, `rust-toolchain.toml`, `.nvmrc`.
- Quality baseline from `ouvidinho`: Prettier + rustfmt, ESLint with layer boundaries, `[workspace.lints]` + clippy,
  strict tsconfig, lefthook + commitlint, `pnpm check`, `pnpm doctor`.
- Hardened baseline: strict CSP, capabilities snapshot test, `single-instance`, redacting log layer.
- `tauri-specta` bindings generated and checked in CI; CI on Linux + Windows; private repo.
- **Done when:** a clean clone runs `pnpm install && pnpm dev` and opens an empty shell on both OSes.

## Phase 2: Core and domain

- `kernel`: ids (uuidv7), `AppError`, `Money`, `Clock`, events.
- `watch`: `WatchItem`, `AlertRule` evaluation (fire on transition), `PriceObservation`, use cases and ports with in-memory fakes.
- **Tests:** rule evaluation across price sequences (drop, rise, flat, first observation), item status transitions, `RunDueChecks` ordering.
- **Done when:** a test adds an item, feeds a scripted price sequence through a fake source and observes exactly the expected alerts, without Tauri.

## Phase 3: Store source and storage

- `storage-sqlite` with migrations from DATA.md; repositories behind the ports.
- `source-store`: JSON-LD extractor, the fetch rungs chosen by the spikes, per-host limiter, URL validation.
- A saved-HTML fixture per tested store so parser tests do not hit the network.
- **Done when:** one real check of a real product page stores an observation (an `#[ignore]` end-to-end test, run by hand).

## Phase 4: Scheduler, notifications, tray

- Tick loop, per-host limiter, backoff, catch-up on start and wake, `Broken` after N failures.
- Desktop notifications, tray icon, close-to-tray, autostart (tested on the author's desktop environment).
- **Done when:** with two items and a fake clock, a day of checks produces the expected observations and one alert; by hand, the
  app survives a suspend/resume and checks the overdue items on wake.

## Phase 5: UI

- Watchlist, item page with chart, alerts feed, settings; fake gateway and `pnpm dev:web`; pt-BR catalog.
- **Done when:** adding a link in the UI shows the first price within a check, and the chart updates live.

## Phase 6: Telegram and packaging

- `notify-telegram`, the guided setup with a test button, token redaction test.
- Installer per OS from CI as a private artifact; the sharing notes in ENVIRONMENT.md verified by installing on a second machine.
- **Done when:** the brother installs it from the file and receives a price alert.

## Phase 7: Flights

- Pick the source from spike S3 and the fallback chain, `Flight` item kind, window search with a request cap, trend-based alerts, the flights screen.
- **Done when:** a real route is watched for a few days and a drop alert is received.
