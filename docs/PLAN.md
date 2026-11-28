# Delivery plan

This file is the scope and the **state table**. Update the table whenever an item is completed.

Order of work: **a polished UI on fake data first**, then the real engine behind the same interface. The UI is what the
users see, and it can be built and judged without waiting on the stores' behaviour. The spikes run beside it.

## Current state

| Phase | Description                                  | State | Notes                                          |
| ----- | -------------------------------------------- | ----- | ---------------------------------------------- |
| -     | Design docs and GitHub repo                  | ✅    |                                                |
| 1     | Foundation and UI shell                      | ⚠️    | pnpm + Cargo workspace, Tauri shell, shadcn `base-nova` on Base UI, `theme.css` (indigo, D14), sidebar + Lista/Alertas/Configurações, theme switch; `pnpm check` green; checked in the browser (light, dark, narrow) and the desktop window opens on Linux. Gap: Windows not tried (CI job and NSIS release job added, not yet run); CI not yet run on GitHub |
| 2     | UI on fake data (the polished product)       | ⚠️    | Watchlist (summary, paste-to-add with preview and goal chips, store/offline banners, filters, rows with sparkline and health), item page (stepped chart with goal line and lowest point, goals panel, 30-check health strip, mark as bought), alerts feed, settings (checks, notifications, Telegram, system, stores, diagnostics, demo scenarios), Ctrl K palette, toasts, sidebar counts. Fake gateway with 6 scenarios (`?scenario=` or Settings). 26 tests; `pnpm check` green; checked in the browser in light, dark, narrow and every scenario. Gaps: not looked at in the desktop window yet; product images are category icons until Phase 8 caches real ones |
| S     | Spikes S1–S5 (SOURCES.md), run beside 1–2    | ⚠️    | S1/S2 done (spikes.md): Kabum, Samsung at rung 1; Amazon at rung 2 with a per-store extractor; ML blocked. S6 done (search + matching, see Phase 6). S3 done (spikes.md): Google Flights read at rung 1, fares from the accessibility labels. Gaps: S4 (ML app token), S5 (tray/autostart), S3 on the users' own routes |
| 3     | Real engine: domain, SQLite, store source    | ⚠️    | `kernel`, `watch` (items with offers, goals, sanity, health, ladder, breaker, `Polite`), `storage-sqlite` (migration, unit of work, screen queries), `source-store` (`wreq` rungs 1–2, block signatures, JSON-LD + Amazon), `pnpm fake-store`, `tauriGateway` (invoke + zod), `open_page`. layered on both sides (D18: store and rung strategies, use cases one per module, pure frontend domain with the `Gateway` port and adapters, enforced by ESLint); 36 Rust + 29 front tests; live run read Kabum, Samsung and Amazon; engine test added Kabum and walked the fake store end to end. Gaps: not clicked through in the desktop window yet; `SourceRegistry` waits for a second source; product images not cached (icons); `Network` does not count as a failure until the probe (Phase 4); test notification answers "next version" |
| 4     | Scheduler, notifications, tray, autostart    | ⚠️    | Scheduler (catch-up, offline probe, stores interleaved), notifier over the outbox (desktop channel, quiet hours, one notification per check, day-old alerts not pushed), Observer to the UI, tray with menu and attention tooltip, close to tray, graceful quit, single instance, autostart read from the OS, desktop test button. Verified: the app on its own checked a due offer, raised an alert and the OS received the notifications (D-Bus). Gaps: real suspend/resume not tried (catch-up covered by tests), close-to-tray, quit and autostart not clicked through, Windows not tried, notification click does not open the page yet Tray polish (2026-11-28): own icons with a red attention dot, menu lines for attention and the last check time, "Checar agora"; bundle metadata; a CSP (`tauri.conf.json`, with a looser `devCsp` for Vite), checked on the built frontend under that header in a browser (renders, fonts load, no violation; inline scripts and http images are blocked as intended). Not checked: the CSP inside the real webview (IPC under `ipc:`), the tray on screen |
| 5     | Telegram and packaging for family            | ⚠️    | `notify-telegram` (Bot API over `wreq`, `TelegramNotifier`), two-step guided setup (token checked by `getMe`, chat found by `getUpdates` and greeted, D20), test and disconnect, channel in the notifier with the store link; `NewLow` re-fires each 1% step (D19); AppImage via `pnpm build`. Verified: setup states in the browser (light, dark, narrow, wrong token, no message yet), a real Bot API call answers `Unauthorized` for a fake token, the AppImage boots on a fresh data folder, registers the tray, checked a due offer on its own and the OS received the alert (D-Bus). Gaps: the full setup with a real bot in the desktop app, the brother installing it on CachyOS/KDE, Windows (D20) |
| 6     | Same product, other stores (discovery)       | ⚠️    | Step 1 done: offers by hand (`AddOffer`/`DropOffer`, read before adding, duplicate refused, the last store kept), item page "Lojas" panel with each price, health and the best one, chart of the best price with "Ver por loja", "Loja · em N lojas" on the watchlist; dropped stores stop counting. Verified: use-case test over SQLite, engine run adding a second fake-store offer, browser in light, dark, narrow (add, duplicate, unreadable link, drop, last store). Step 2 (S6) done on 6 real Samsung products searched at Kabum and Amazon: 0 false "same" on 59 labelled candidates (spikes.md). Step 3 done: matching policy in `watch` (the S6 table reproduced in a test), search for Amazon (EAN, title), Kabum (model, title) and VTEX/Samsung (EAN) with saved result pages, `candidates` (migration 0003), `FindOffers`/`AcceptCandidate`/`RejectCandidate`, search after adding and weekly, review card on the item page (browser, light and dark); engine run searched Amazon for a real Kabum PS5 and judged 6 results right but one (`PlayStation®5 Slim Edição Digital`, no 825GB in the title, left in discarded). Gaps closed on 2026-11-28: an accepted candidate is stored as `origin = found`; a title without the capacity (`PlayStation®5 Slim Edição Digital`) is now probable, the S6 table unchanged; after adding, the app opens the item page, says it is searching the other stores and a banner at the top leads to the review card when results arrive; Magazine Luiza and Casas Bahia searches tried (S6b) and left unsupported (Akamai at rungs 1–2, D7). A user journey on real stores (spikes.md, 2026-11-28) found and fixed: Amazon search behind an Akamai interstitial now read as blocked, Samsung searched by title (VTEX `ft=`), matching by the shorter title and with model-line editions, bundles both ways, one tick per store, Mercado Livre refused without a request. Manual price (2026-11-28): a pencil on each store of the item page types a price, stored as a `manual` check and observation, taken through the same sanity and alert rules (a value over 40% away asks twice in the UI, and the backend accepts it); use-case test over SQLite, browser on the fake gateway. A store the app cannot read (Mercado Livre, Magazine Luiza) is added by link plus the typed price (`offers.manual`, migration 0007): no request, skipped by the scheduler, "check now" and the stores screen, stale after two weeks without a new price; use-case test over SQLite, browser on the fake gateway; the desktop window is not clicked yet. Search intelligence (2026-11-28): stores that block the app (Amazon, Mercado Livre, Magazine Luiza, Casas Bahia) get a button that opens their search in the browser (`manual_searches`, built in the backend); an added or accepted store that shows a GTIN or model code the item lacked triggers a new search with it (`Added.learned`); generic search for stores with no adapter (S7: Terabyte, Carrefour and every host the person watches), checked live on Terabyte and Carrefour at rung 2 with a title query (4 products each, price and title read). Pelando (2026-11-28, D29, S8): searched like a store at rung 1 (promotion links become candidates; live price kept, expired none), "Ver no Pelando" button on the item page, Settings → Pelando switch (default on); parser tested on a saved page, use-case test for the already-owned store, checked live at rung 1 and in the browser (switch on and off). Gaps: S6 not rerun on the users' own items (their database is empty); not clicked in the desktop window; the card does not say "found via Pelando" |
| 7     | Flights                                      | ⚠️    | Spike S3 done (spikes.md). UI on fake data done: `/flights` cards (best pick = earliest date within 3% of the window's cheapest, day strip, Google's verdict, history), add dialog, archive. Engine done (D23): `FlightWatch` aggregate and use cases in `watch`, `source-flights` (Google Flights at rung 1, parser tested on saved S3 pages), migration 0005, flights query, Tauri commands, the first search in the background ("Procurando voos…" on the card), one due flight per scheduler tick every 12 h. Verified: domain and use-case tests (time filter, early pick, offline retry, archive), the engine test searched Google for real (GRU→Salvador after 18h: R$ 315 Gol 22:05, verdict low R$ 116) and the contract test parses it, browser (add → searching → filled). Alerts done: a `new_low` when the chosen price is at least 1% under every earlier check, in the check's transaction, in `flight_alerts` (migration 0006), delivered with the items' alerts (desktop, Telegram: "Menor preço já visto: São Paulo (GRU) → Calama") and shown in the feed with a link to `/flights`; verified by a use-case test (fires once, delivered once, not again on the same price), the notification text test and the browser feed. Flight page done (`/flight/:id`, opened from the card): price over checks with a line per date, the last check per date, the route's alerts; `flight_detail` query tested, browser checked. Gaps: only the cheapest fare per date is stored, so the page cannot list every flight of a check; "Done when" needs a real route watched for a few days in the desktop app until a drop alert arrives; not clicked in the desktop window; passengers: Google's query does not take them, so the page is read for 1 adult and the price is multiplied by the adults (a party's seat buckets are not seen) |
| 8     | Insights and polish (ideas of 2026-11-28)    | ⚠️    | Price verdict on the item panel from its own 90-day history (lowest in N days, spiked and came back, below/above normal), pure `priceVerdict` with tests, checked in the browser. Weekly summary done: every 7 days (the clock starts on first run), `texts::weekly_summary` (counts and the three biggest falls, unit-tested), sent on desktop and Telegram outside quiet hours; verified that the first run starts the clock in the debug app, not yet a real send. Notification click done on Linux (`notify-rust` 4.19, the version the plugin already compiled): the alert carries an "Abrir" action, a click shows the window and goes to `/item/<id>` or `/flight/<id>`; verified in the real app with a click while the banner was up. A click after the banner timed out is not confirmed. The notification carries the app icon (embedded, written to the cache folder; GNOME ties it to our window and needs the `image-path` hint) and the weekly summary goes through the same path. Product pictures done: `og:image` downloaded one per minute (https only, raster, 600 KB cap, a failed try is remembered) into `item_images` (migration 0008), read through the `product_image` command as raw bytes and shown as a blob URL (the list, palette, inspector); the page refreshes when one arrives; Settings → Sistema has the switch, the size and "Limpar fotos". Verified in the desktop app: download, display, clear, refill. A custom URL scheme was tried first and never reached the handler in WebKitGTK. Generic search: Pichau added (its results live in script, read as quoted slugs; fixed search address), Kalunga/Americanas/Fast Shop tried and left out (spikes.md S7 follow-up). Shipping done (D26): typed per store on the item page, "+ frete = total" and the best store by total, display only (goals and alerts stay on the store's price); `offers.shipping_minor` (migration 0009), storage test, `bestOffer` tests, checked in the browser. EAN at Kabum / model at Amazon: closed on the S6 evidence (spikes.md), not built. S6 on the people's own products still waits for real items in the app (the database is empty). Next: the remaining ideas |
| 9     | Data and flights (ideas of 2026-11-28, part 2) | ⚠️    | Backup done: Settings → Sistema "Cópia de segurança" exports the whole database to Downloads as one file (VACUUM INTO, without the Telegram token and the AI key) and restores from a pasted path (older schema migrated, newer refused, a safety copy `before-import` kept, foreign keys checked before commit, secrets already saved kept). Tested on SQLite (storage test) and in the desktop app (export, refuse a non-backup, restore into an empty database). Flights done: every flight the page listed for a date is kept (the cheapest 10, `flight_options`, migration 0010) and listed on the flight page with the ones before the time filter marked; Google's verdict turning "low" is an alert of its own (`verdict_low`, once per check, never together with a new low; first check included), in the feed, the notification and Telegram. Verified: use-case test, notification text, contract regenerated from a real Google Flights search (10 flights kept, a verdict alert). Learning done (D28): the card counts the person's past verdicts on each store's probable results (SQL over `candidates`, no new table); 5+ verdicts and 90% accepted ticks that store's probable results, 20% or less accepted says so; unit tests (rule, ticking) and a SQLite test (counts). Next: EAN/model search, S6 on real products |

Legend: ✅ done · ⚠️ partial (describe the gap in Notes) · ❌ not started.

## First delivery scope (Phases 1–5)

Watch products by link, check them on a schedule from the user's own machine, keep price history, alert on a target price,
a percentage drop or a new low, notify by desktop notification and optionally Telegram, live in the tray, start with the
OS, Linux and Windows, pt-BR UI. **Out:** discovery in other stores (Phase 6), flights (Phase 7), accounts, any server, auto-update, macOS, mobile (D24), public distribution.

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
- Installer: AppImage built locally (the brother is on CachyOS/KDE; Windows waits for a Windows user); he installs it
  from the file and receives an alert.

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
