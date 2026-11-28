# Delivery plan

This file is the scope and the **state table**. Update the table whenever an item is completed.

Order of work: **a polished UI on fake data first**, then the real engine behind the same interface. The UI is what the
users see, and it can be built and judged without waiting on the stores' behaviour. The spikes run beside it.

## Current state

| Phase | Description                               | State | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----- | ----------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| -     | Design docs and GitHub repo               | ✅    |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 1     | Foundation and UI shell                   | ⚠️    | pnpm + Cargo workspace, Tauri shell, shadcn `base-nova` on Base UI, `theme.css` (indigo, D14), sidebar + Lista/Alertas/Configurações, theme switch; `pnpm check` green; checked in the browser (light, dark, narrow) and the desktop window opens on Linux. Gap: Windows not tried; CI not yet run on GitHub                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2     | UI on fake data (the polished product)    | ⚠️    | Watchlist (summary, paste-to-add with preview and goal chips, store/offline banners, filters, rows with sparkline and health), item page (stepped chart with goal line and lowest point, goals panel, 30-check health strip, mark as bought), alerts feed, settings (checks, notifications, Telegram, system, stores, diagnostics, demo scenarios), Ctrl K palette, toasts, sidebar counts. Fake gateway with 6 scenarios (`?scenario=` or Settings). 26 tests; `pnpm check` green; checked in the browser in light, dark, narrow and every scenario. Gaps: not looked at in the desktop window yet; product images are category icons until Phase 3 caches real ones                                                                                                                                                                      |
| S     | Spikes S1–S5 (SOURCES.md), run beside 1–2 | ⚠️    | S1/S2 done (spikes.md): Kabum, Samsung at rung 1; Amazon at rung 2 with a per-store extractor; ML blocked. Gaps: S4 (ML app token), S3 (flights, Phase 7), S6 (discovery), S5 (tray/autostart)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 3     | Real engine: domain, SQLite, store source | ⚠️    | `kernel`, `watch` (items with offers, goals, sanity, health, ladder, breaker, `Polite`), `storage-sqlite` (migration, unit of work, screen queries), `source-store` (`wreq` rungs 1–2, block signatures, JSON-LD + Amazon), `pnpm fake-store`, `tauriGateway` (invoke + zod), `open_page`. layered on both sides (D18: store and rung strategies, use cases one per module, pure frontend domain with the `Gateway` port and adapters, enforced by ESLint); 36 Rust + 29 front tests; live run read Kabum, Samsung and Amazon; engine test added Kabum and walked the fake store end to end. Gaps: not clicked through in the desktop window yet; `SourceRegistry` waits for a second source; product images not cached (icons); `Network` does not count as a failure until the probe (Phase 4); test notification answers "next version" |
| 4     | Scheduler, notifications, tray, autostart | ⚠️    | Scheduler (catch-up, offline probe, stores interleaved), notifier over the outbox (desktop channel, quiet hours, one notification per check, day-old alerts not pushed), Observer to the UI, tray with menu and attention tooltip, close to tray, graceful quit, single instance, autostart read from the OS, desktop test button. Verified: the app on its own checked a due offer, raised an alert and the OS received the notifications (D-Bus). Gaps: real suspend/resume not tried (catch-up covered by tests), close-to-tray, quit and autostart not clicked through, Windows not tried, notification click does not open the page yet                                                                                                                                                                                               |
| 5     | Telegram and packaging for family         | ❌    |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 6     | Same product, other stores (discovery)    | ❌    | Designed: SOURCES.md, D15, D16; VTEX EAN search verified (S6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 7     | Flights                                   | ❌    |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

Legend: ✅ done · ⚠️ partial (describe the gap in Notes) · ❌ not started.

## First delivery scope (Phases 1–5)

Watch products by link, check them on a schedule from the user's own machine, keep price history, alert on a target price,
a percentage drop or a new low, notify by desktop notification and optionally Telegram, live in the tray, start with the
OS, Linux and Windows, pt-BR UI. **Out:** discovery in other stores (Phase 6), flights (Phase 7), accounts, any server, auto-update, macOS, public distribution.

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

- `kernel` + `watch`: `WatchItem` with its offers (D15; the UI still adds one link per item), state machines, best price, `CheckOutcome`, `AlertRule` policies, price sanity, use cases, Unit of Work,
  builders and in-memory fakes ([ARCHITECTURE.md](ARCHITECTURE.md)).
- `storage-sqlite`: migrations from DATA.md, the item repository, the alerts outbox, read-side queries per screen.
- `source-store`: `SourceRegistry`, JSON-LD extractor (price by the "Which price" rule, plus identity: GTIN, brand, MPN),
  the Amazon buy-box extractor, rungs 1–2 (`reqwest`, `wreq`) as S1/S2 decided, block detection by page signature,
  `RateLimited` and `CircuitBreaker`.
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

## Phase 6: Same product, other stores

Design in [SOURCES.md](SOURCES.md#same-product-other-stores-discovery-phase-6), D15, D16. Each step ships a polished slice.

1. **Offers by hand:** "Adicionar outra loja" on the item page (paste a link), offers list with each store's price and
   health, best price and "em N lojas" on the watchlist, chart of the best price with per-store lines.
2. **Spike S6** on the users' real items: which stores search by GTIN / MPN, and the matching policy's verdicts vs. the truth.
3. **Discovery:** `ProductSearch` for VTEX (by EAN), Kabum and Amazon search pages (ML if S4 has a token), the matching
   policy with its tests from saved candidates, review card on add and on the item page, weekly re-search.
4. **AI judge (optional):** `MatchJudge` with the user's key, for `probable` candidates only.

- **Done when:** pasting one real link finds the product in at least two other stores the users use, the review card is
  right on the S6 set, and an alert names the store with the best price.

## Phase 7: Flights

- Source chosen by spike S3 plus a fallback, `Flight` item kind, date-window search with a request cap, trend-based alerts, flights screen.
- **Done when:** a real route is watched for a few days and a drop alert arrives.
