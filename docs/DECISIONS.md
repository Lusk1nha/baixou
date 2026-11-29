# Decisions

Each decision has the reason and the **trigger to revisit**. Without a trigger, it does not come back to the table.

## D1 — Desktop app in the tray, no server

Each person runs their own copy; checks use their residential IP, which is what keeps most stores from blocking us. No
accounts, no hosting cost. **Revisit when:** someone wants alerts while their computer is off most of the day (then
`baixou-daemon` on an always-on machine, same use cases).

## D2 — Tauri 2 + Rust core + React

Light in the tray, native notifications and autostart, and the author already runs this stack in `ouvidinho`.
**Revisit when:** a store can only be read with a full browser engine on every check and the webview rung is not enough.

## D3 — Backend patterns from `leadpulse`, sized for one process

Layers per context, ports with fakes, discriminated results from sources, strategy + registry, decorators, Unit of Work with an
outbox for alerts, read-side queries, never deleting. Left out: Postgres, a job queue, permissions, sessions, multi-tenant
concerns. **Revisit when:** a pattern costs more code than the problem it solves here.

## D4 — UI first, on fake data

The polished UI is built and judged against a fake gateway before the real engine, while spikes find out what the stores allow.
**Revisit when:** a spike shows the core idea is not feasible for the stores the users need.

## D5 — shadcn CLI on Base UI, components used as generated

Fastest path to good-looking components; `ouvidinho` confirmed the CLI supports Base UI (`-b base`). No separate `packages/ui`.
**Revisit when:** a second app needs the same components.

## D6 — Security intentionally light

No login, no server, no shared data: the effort goes into the product. The cheap basics stay (SECURITY.md).
**Revisit when:** the app is published or shared beyond a few people, or gains any network-exposed surface.

## D7 — Prices from JSON-LD first, a fetch ladder per host

One extractor for many stores, resistant to layout changes; heavier fetchers only for hosts that block. No proxies, no
CAPTCHA solving. **Revisit when:** a store the users need cannot be read at any rung (then it is documented as unsupported).

## D8 — Check outcomes are values, alerts go through an outbox

Blocked or out of stock are normal and must be visible; an alert must survive a crash and never repeat. **Revisit:** no.

## D9 — One SQLite file per install, nothing deleted by the user

History is the product's memory (lowest price, savings). Archive instead of delete. The one exception is Settings → Sistema →
"Apagar tudo", which the person confirms in an alert dialog: it empties the database and the webview's preferences, turns
autostart off and restarts into a clean first run, but first leaves `before-reset.sqlite` next to the database (the data
without the Telegram token and the AI key; "Restaurar de um arquivo" brings it back). **Revisit when:** the database passes a
size that hurts startup (measure first).

## D10 — Feature-first frontend from `leadpulse`, stack from `ouvidinho`

Per-context layers (superseded in shape by D18), React Compiler, texts in `strings.ts`, colours in one `theme.css`.
TanStack Router instead of react-router: no auth guards here, and it is what `ouvidinho` uses. **Revisit:** no.

## D11 — English names in code, pt-BR on screen

Rust and its crates are English-first; `leadpulse` uses Portuguese domain names, but this is a small solo project where one
language in the code is simpler. **Revisit when:** the domain vocabulary becomes ambiguous in English.

## D12 — Flights after products

Products are the main need and the most predictable sources; flights depend on an unofficial source or a small quota.
Google Flights' own tracking covers the gap meanwhile. Finding the same product in other stores (Phase 6) comes first:
it serves the main need. **Revisit when:** products are in daily use (Phase 5 done).

## D13 — Sharing by sending the installer

No store, no public release, no auto-update. **Revisit when:** more than a handful of people use it.

## D14 — Identity: indigo accent, shadcn `base-nova`, Inter

Indigo as the brand colour keeps green and red free to mean "price down" and "price up", so a drop is always the loudest
thing on screen. `base-nova` is the shadcn preset `leadpulse` also uses; Inter Variable with tabular figures for prices. Values
live in the BRAND block of `theme.css`. **Revisit when:** the polished watchlist (Phase 2) looks off in either theme.

## D15 — An item is the product, with one offer per store

The user wants "the PS5", not "this Kabum link". A `WatchItem` holds the product's identity and **offers** (one per store
link); checks run per offer, goals evaluate the item's best fresh price. Modelled now, before the first migration, so
adding stores later (by hand or by discovery, Phase 6) needs no schema change. Until Phase 6 the UI shows one offer per item.
**Revisit when:** offers add real cost to Phase 3 that a single-link item would not (then keep the tables, hide the concept).

## D16 — Same-product matching: identifiers first, AI only for the gray zone, the user confirms

A wrong match shows a fake low price and fires false alerts, so precision beats recall. Only a GTIN or brand + MPN can say
"same"; hard vetoes (capacity, edition, bundle, voltage, condition, accessory) say "different"; title similarity can only
say "probable". An optional LLM (`MatchJudge`, off by default; a local model or the user's own key, D22) judges the probable ones and can never
override a veto. Nothing is watched without the user's click; rejections are remembered. **Revisit when:** after a few
months of use, accepted "same" verdicts were right almost always (then auto-accept `same` and only ask for `probable`).

## D17 — Engine plumbing: `wreq` only, `rusqlite`, IPC with `invoke` + zod

One HTTP client for both rungs (`wreq` plain at rung 1, Chrome emulation at rung 2, per S1/S2) instead of `reqwest` +
`wreq`. `rusqlite` (bundled) behind a `Mutex<Connection>`: synchronous, simple transactions, no query macros to keep in
sync. IPC is hand-written `invoke` calls validated by zod schemas, tested against DTOs captured from a real run, instead of
`tauri-specta` (release-candidate pins for ~20 commands whose shapes `types.ts` already defines).
**Revisit when:** a DTO drifts from `types.ts` without a test noticing (then generate bindings), or SQLite work blocks
the async runtime noticeably (then a dedicated database thread).

## D18 — Layered, domain-driven code on both sides

Backend: the `watch` domain owns the rules (aggregate, entity, value objects, `HostProfile` states, factories); use cases
are one module each behind the `Watch` facade; stores and fetch rungs are Strategies behind registries in `source-store`;
ports (`Storage`, `PriceSource`) have adapters and fakes. Frontend: the same shape (pure `domain/` kernel, `Gateway` port
with Tauri and fake adapters picked by a factory, per-context `domain / application / ui`), enforced by ESLint. The
pattern map is in ARCHITECTURE.md and FRONTEND.md. Observer (domain events to the UI and the notifier) lands with the
scheduler in Phase 4, when something happens without a user action; Singleton is not used: the composition root builds
one instance and injects it. **Revisit when:** a layer only forwards calls with no rule of its own for a whole phase.

## D19 — "Menor preço já visto" alerts again on each real new low

Firing only on the transition meant a price sliding 4.289 → 4.199 → 3.999 alerted once, at the least interesting step.
`NewLow` now fires whenever the best price is a new low **and** at least 1% below the last `new_low` alert's price (read
from `alerts`, no schema change), so cents of noise do not repeat it. Other goals still fire on the transition.
**Revisit when:** a slow slide (many sub-1% steps) hides a real drop from the user, or new-low alerts feel noisy.

## D20 — Telegram: a bot per person, chat found by `getUpdates`, AppImage for the family

Each person creates their own bot with @BotFather (no shared bot, no server). After pasting the token they write to the
bot and the app reads the chat from `getUpdates`, so nobody has to find a chat id; a "Pronto!" message proves it worked.
Messages are plain text (no Markdown escaping) with the store link, which Telegram makes tappable. Sharing is the
AppImage for now: the users are on Arch-based Linux. **Revisit when:** a bot with a webhook is used (then `getUpdates`
fails and a manual chat id is needed), or someone on Windows wants the app (then the NSIS build in CI).

## D21 — Discovery searches through the `PriceSource` port

The design named a separate `ProductSearch` port. Searching a store is the same act as reading it (same host, same rung,
same politeness and circuit breaker, same registry of store adapters), so it is two methods on `PriceSource` and two on
`StoreAdapter`, with one fake. **Revisit when:** a source searches but does not read prices, or reads but cannot search
in a way that needs its own wiring (flights, a paid search API such as SerpAPI).

## D22 — The AI judge speaks the OpenAI chat format, a local Ollama first

The judge should cost nothing and send nothing out by default. Ollama runs a small model on the user's machine and
answers the same `/v1/chat/completions` and `/v1/models` calls as OpenAI, Groq, OpenRouter and Gemini, so one adapter
(`judge-llm`, over the `wreq` already in the build) serves a free local model and any hosted one with the user's key.
Settings asks for an endpoint (Ollama's by default), an optional key and a model picked from the endpoint's list. No
model is bundled: it would add gigabytes to the AppImage and a new dependency. The judge only ever sees `probable`
candidates and its opinion only ticks or unticks them (D16). **Revisit when:** a provider the users want does not speak
this format, or a few months of opinions show the judge is wrong often enough that the users untick its picks (then
drop it, or try a bigger model).

## D23 — Flights are their own aggregate, read from Google Flights directly

The design had a flight as a kind of `WatchItem` with an offer per source. A flight has no store offers, product identity
or goals, and a check is one search per departure date, so it is its own small aggregate (`FlightWatch`) with its own
port (`FlightSource`), tables and screen, sharing the scheduler, `Polite` and the event bridge. Spike S3 showed Google
Flights' results page is server-rendered and readable with a plain request, so it is the only source (`source-flights`);
its alerts are a `new_low` (at least 1% under every earlier check, D19's step) written to a sibling outbox,
`flight_alerts`, which the notifier and the feed read with `alerts`. **Revisit when:** Google blocks plain requests for a
real route (then Travelpayouts as the fallback), or flights need goals and alerts shaped like a product's (then share
the rules).


## D24 — Android is possible but not built: the core compiles, the background job does not exist

Spike (2026-11-28): `watch`, `storage-sqlite`, `source-store` (wreq + BoringSSL) and `notify-telegram` pass
`cargo check --target aarch64-linux-android` with NDK 26 (`CC_`/`AR_aarch64_linux_android` pointed at the NDK's clang).
Only `cargo check`: nothing linked or ran on a device. The blocker is not the code but the model: the scheduler lives in
the app process, and Android kills it in the background; tray, autostart and single instance do not exist there. A real
port needs `cfg(desktop)` around those in the shell and a WorkManager job (Kotlin, ~15 min at best, inexact) that calls
the check use case, which is acceptable for the low-frequency, gentle-to-stores rule. iOS is out: it does not allow
periodic background fetching like this. Until then, Telegram (D20) is how alerts reach the phone, at no cost.
**Revisit when:** someone wants to read the list or get alerts on a phone and Telegram is not enough, then start with
`pnpm tauri android init` and the WorkManager job. If a phone only needs to *view* the list, that needs sync between
devices and breaks D1 (no server), so it is its own decision.

**What is missing for Android** (in risk order; nothing below is started):

1. Prove it runs: the shell crate (`baixou`), `judge-llm` and `source-flights` for the Android target (only four crates
   were `cargo check`ed); a link that closes; `wreq` TLS and root certificates at runtime on a device.
2. The WorkManager job (Kotlin, 15 min at best, inexact, Doze and battery saver) that calls one check run in Rust and then
   delivers the outbox. The scheduler loop only runs while the app is open; opening it already catches up (state is in the
   database).
3. `pnpm tauri android init` (`gen/android`), identifier, `minSdk`, icons, permissions (`INTERNET`, `POST_NOTIFICATIONS`
   on Android 13+).
4. `cfg(desktop)` around what does not exist on a phone (`lib.rs`, `tray.rs`): tray, close to tray, autostart, single
   instance; the desktop notifier replaced by the mobile notification plugin.
5. UI for touch: back button, safe areas, bottom navigation, dialogs as sheets, no Ctrl K, store links through an intent.
6. Distribution: a signed APK (keystore, CI job with SDK and NDK), sideloaded from the release; no Play Store.
7. Tests on an emulator and a real device: add, check in the background, receive the alert.

## D25 — An update notice, and an in-place update where the install can replace itself

The app asks GitHub's releases API once a day (`commands/update.rs`, cached in memory, one `wreq` GET) and, when the
latest `vX.Y.Z` is newer than the running version, shows a strip under the topbar, on every screen, with the action and
"Depois" (hides that version, in `localStorage`). There is no setting to turn the check off.

**Update in place (revised 2026-11-28).** On an AppImage or a Windows install the action is "Atualizar agora": the
`install_update` command (`tauri-plugin-updater`, used from Rust only) reads the signed `latest.json` of the latest release,
downloads the installer with progress, verifies its signature against the public key in `tauri.conf.json`, stops the
background work, installs and restarts. On `.deb`, `.rpm` and the AUR package a package manager owns the files, so the action
stays "Baixar" (opens the releases page). The plugin brings its own `reqwest`; our code still uses `wreq` only (D17).
The release job signs with `TAURI_SIGNING_PRIVATE_KEY` (a repository secret; **if it is lost, installed apps can never update
themselves again**) and attaches `latest.json`; without the secret it builds unsigned and the app falls back to the page.
**Revisit when:** anyone minds the daily request (then a switch in Settings).

## D26 — Shipping is typed by the person and only compares stores

Shipping depends on the address and no store page publishes it (the saved Kabum, Samsung and Amazon pages carry no
`shippingDetails`), so Baixou does not guess it. The person can type what a store charges them (0 is free) on each store of
an item; the item page then shows "+ frete = total" and marks the best store by price plus shipping. Goals, the chart and
alerts stay on the store's own price, so history is not rewritten. Stored in `offers.shipping_minor` (migration 0009), outside
the aggregate. **Revisit when:** the person asks for goals on the total (then it becomes part of the item's price rule and the
history needs a decision), or a store starts publishing a shipping quote for a postcode.

## D27 — Linux packages: AppImage, .deb, .rpm and an AUR `-bin` built from the .deb; Windows NSIS added, untested

A release attaches the AppImage, a `.deb` and an `.rpm` (all from `ubuntu-24.04`) and `SHA256SUMS`. The AppImage bundles
its glib, so on a rolling distro (Arch) the system's tray library can need symbols the bundled one lacks; the `.deb` and
`.rpm` link the system's libraries instead, which is why `baixou-bin` on the AUR repackages the `.deb` and not the
AppImage. They also give a stable binary path for autostart. The tray library is loaded at run time, so the packages
declare it explicitly. A source `baixou` package is not offered: a long Rust and Node build for every user, twice the
upkeep. Windows (2026-11-28): the code was already guarded (`notify-rust` and the AppImage entry are Linux-only, file modes are
`cfg(unix)`), so `ci.yml` now runs clippy and the tests on `windows-2025` and `release.yml` builds a per-user NSIS
installer (pt-BR) onto the draft release. Nothing has run on a real Windows yet: BoringSSL on MSVC, the tray and
notifications there are unverified, and notification clicks do not open the page (plain plugin notification). Unsigned,
so SmartScreen warns. **Revisit when:** the Windows CI job fails, someone installs it and finds a bug, a user asks for a
source build, or Flathub is wanted.

## D28 — The review card learns from the person's own verdicts, per store

Every accept and discard of a candidate is already stored (`candidates.status`, with the policy's verdict), so no new data is
kept. For each store, the card counts the person's past verdicts on its **probable** results (the only ones they judge by
hand). With at least 5 verdicts: 90% accepted or more makes the store `trusted` (its probable results start ticked, unless
the AI judge says another version), 20% accepted or less makes it `distrusted` (a line says so; nothing is hidden or
ticked). Proven matches and the "nothing is watched without a click" rule are unchanged. Per store, not per word ("Pro is
another product" is already a policy veto, D16), because a store's habits (variants, marketplace sellers) are what the
person's verdicts actually measure. **Revisit when:** a trusted store produces a wrong tick the person has to undo (then a
higher bar or per-reason counts), or the person wants to see and reset what was learned.

## D29 — Pelando finds store links and has a button; it is never a price source

Asked on 2026-11-28 (spike S8). Pelando is community deals: a post is a user's pointer to a store, so its price is a
claim that goes stale in hours and may need a coupon, and its reviews are votes and comments. The rule that alerts fire only
from a fresh, sane read of the store stays. So Pelando is used for two things only: (1) **discovery**: it is one more
searched host (`StoreAdapter` with `search_host`, free-text queries only), each promotion's `sourceUrl` becomes a candidate
that goes through the same matching policy, review card and accept (the store's page is read then). A live deal keeps its
price in the card, an expired one has none; links that are short, Pelando's own or to an unsupported store (Mercado Livre)
are dropped; a store the item already has is not offered twice. (2) **A button "Ver no Pelando"** on the item page, which
opens its search in the browser (a `ManualSearch`), for the analysis and temperature. One setting (`pelando`, default on,
Settings → Pelando) turns both off: the shell hides the host from the search and the button without a restart. The product
name goes to Pelando, like to any store searched. Politeness is unchanged (its own host slot, gap and breaker; two
searches per item a week). **Revisit when:** Pelando answers a challenge (then only the button stays), the person wants
"found via Pelando" or the temperature in the review card (a column on `candidates`), or "deals of the day" for
products not watched yet (a feed, not a search).

## D30 — The AI judge reads the person's own verdicts as reference

The same accepts and discards D28 counts also teach the AI judge (D16): each question carries the person's 3 latest
accepted and 3 latest discarded probable results (item name and result title) as a reference list in the instructions.
Not as earlier chat answers: measured on the S6 gray zone, `qwen2.5:7b` copied the last one (5 of 17 true pairs right
and a false "same"), while the reference list gave 13 of 17 with no false "same" (12 without examples). Nothing new is
stored and nothing leaves the machine with Ollama; with a hosted endpoint those titles are sent too (only product
listings, as before). The judge still only ticks or unticks probable ones. **Revisit when:** a wrong tick follows from an
example (then examples only from the same store or category), or a larger model makes the examples useless. With
`qwen2.5:14b` they help more, not less: 12 of 17 without, 16 of 17 with, no false "same" (now the suggested model).

## D31 — A flight watch is the dates the person wants; the window around them is the plus

D23 modelled a watch as a window of departure dates plus a fixed trip length, and picked the earliest date near the
cheapest. The owner's real trip (GRU → Calama, out 4 Feb, back 10 Feb) is one pair of dates, so the form turned it into a
7-day window and the page led with another day. Now a watch holds the wanted departure (`target_date`), the trip length
follows the return date, and 0–3 days of slack either side are searched for comparison only: the pick, the alerts and the
chart follow the wanted date; a cheaper neighbour is a hint. Places are picked from a bundled airport list and the query
carries the code as `XXX airport` (spike S8: a city name can mean another place, `Roma` found no fares, `Rome` did; a bare `CJC`
is not understood, `CJC airport` is). Watches made before keep the early-pick rule (`target_date` NULL). **Revisit when:** the
list lacks an airport people need (then a free-text fallback sent as typed), Google changes how it reads `XXX airport`, or
the sales horizon is measured (now 330 days, a guess between 310 listed and 352 not).


## D32 — On NVIDIA (Linux) the webview runs without WebKit's DMA-BUF renderer

The owner's 0.4.0 AppImage (bundled WebKitGTK 2.52.6) froze for good on the item page: the backend idle, one
`WebKitWebProcess` thread at 100%. On the same machine (RTX 3060, driver 580, GNOME Wayland) the DMA-BUF renderer cost
~35% CPU for one spinning element, 14% of it on the window's main thread (the thread that handles clicks and IPC); without
it ~8%, 1% on that thread. Navigation timings are the same either way. Its Skia GL contexts also crash inside
`libnvidia-eglcore` when the web process exits (`GrDirectContext::~GrDirectContext`, seen in every few test runs). WebKit
reads the switch only from the environment and `set_var` is `unsafe` (forbidden in the workspace), so the shell `exec`s
itself with `WEBKIT_DISABLE_DMABUF_RENDERER=1` when `/proc/driver/nvidia/version` exists and the variable is unset (a
value the person set wins; the startup log says `dmabuf_off`). Other GPUs keep the default. Without DMA-BUF the window
has no accelerated backing store, so anything that makes the page *enter* accelerated compositing later kills the app
(`AcceleratedBackingStore::update` on a null `this`): the theme switch's view transition did, on the first try, and the
owner hit it within a day; WebKitGTK now gets the colour fade instead (`isWebKitGtk`, tested), and 30 switches pass. The freeze itself was never
reproduced on demand (`tauri-driver` on a copy of the data: the owner's two scenarios repeated, 46 min of randomized runs on both builds), so this is the
most likely cause removed, not a proven one. **Revisit when:** the app dies or freezes with `dmabuf_off=true` in the log (a crash core in `AcceleratedBackingStore` means
another way into compositing: find it, as with the view transition) (then
take its stack, see ENVIRONMENT.md), WebKitGTK or the NVIDIA driver fix explicit sync with DMA-BUF, or the bundled
WebKit moves past 2.52.
