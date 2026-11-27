# Price sources

Everything here is **hypothesis until its spike passes** (see the end of this file). Stores and flight providers change
without notice, so the design assumes every source can break and says what happens when it does.

## Port

```rust
trait PriceSource {
    fn supports(&self, kind: &WatchKind) -> bool;
    async fn fetch(&self, kind: &WatchKind) -> CheckOutcome;
}
```

A source never returns an error for an expected situation: it returns a `CheckOutcome` (discriminated result, the
`leadpulse` gateway pattern). Sources are chosen by `SourceRegistry` and wrapped by the `RateLimited`, `CircuitBreaker` and
`Fallback` decorators (ARCHITECTURE.md).

## Check outcomes and item health

Every check is stored with its outcome (DATA.md, `check`). How each one is detected and what the user sees:

| Outcome          | Detected by                                                        | Shown as                              | Counts as failure |
| ---------------- | ------------------------------------------------------------------ | ------------------------------------- | ----------------- |
| `Read`           | JSON-LD, embedded state or API gave a valid price                   | Updated, "seen 2 h ago"               | no                |
| `OutOfStock`     | The page or API says unavailable                                    | Out of stock, "we'll tell you when it's back" | no        |
| `Blocked`        | 403/429, a challenge or CAPTCHA page signature                      | Blocked                               | yes               |
| `PriceNotFound`  | Page loaded (200) but no price could be extracted                   | Price not found                       | yes               |
| `Gone`           | 404/410, or redirected to a home or a different product (SKU/title mismatch) | Link no longer valid        | yes               |
| `Network`        | Timeout or connection error **while the connectivity probe passes** | Store unreachable                     | yes               |
| `Suspicious`     | The sanity policy rejected a read (jump of more than ~40%)          | Nothing yet; re-checked soon          | no                |

If the connectivity probe fails, the run stops and nothing is recorded as a failure: the UI shows "No connection" instead.

Derived item health (ARCHITECTURE.md, `ItemHealth`):

- **Healthy:** last good read within 2 intervals.
- **Stale:** no good read for more than 2 intervals. The price is shown greyed with "last seen …". Never shown as current.
- **Needs attention:** 3 consecutive failures → item `Broken`, one notification, tray badge, filter "Needs attention".
- **Store blocked:** the host's circuit breaker is open (several `Blocked` across items). One banner for the store with
  **Try with browser** (one rung up the ladder) and **Pause store 24 h**.

Rules: alerts only fire from a `Read`. A stale or failed item never triggers a goal. For debugging extractors, the last page that
returned `PriceNotFound` per host is kept on disk (one file per host, overwritten, never sent anywhere).

## Stores (`source-store`)

### Reading the price: JSON-LD first

Large stores publish `<script type="application/ld+json">` with a schema.org `Product` and its `offers.price`
(for Google Shopping). One parser then serves many stores and survives layout changes, unlike per-store CSS selectors.

Order of extraction for one page:

1. JSON-LD `Product → offers` (`price`, `priceCurrency`, `availability`; `AggregateOffer.lowPrice` as a fallback).
2. Embedded app state (`__NEXT_DATA__` and similar) through a small per-store adapter, only where JSON-LD is missing.
3. Store API when one exists (Mercado Livre).

A store that needs a selector gets a tiny, tested per-store extractor. It is the last resort, not the default.

### The fetch ladder (anti-block)

Start at the cheapest rung and move up **per host**, only when the host blocks:

| Rung | Fetcher                        | Cost             | Notes                                                         |
| ---- | ------------------------------ | ---------------- | ------------------------------------------------------------- |
| 1    | Plain HTTP client (`reqwest`)  | lowest           | Fine for stores without bot protection                        |
| 2    | Browser-impersonating client   | low              | Matches the Chrome TLS/HTTP2 fingerprint (candidate: `wreq`)  |
| 3    | Hidden webview window          | medium           | Tauri's own webview loads the page: a real engine, real JS    |
| 4    | Sidecar with a headless browser| high, last resort| Only if rung 3 is not enough; adds a bundled binary           |

The host → rung mapping is learned and stored (`host_profile`), so a store that needed rung 2 once starts there next time.
Moving up needs a recorded reason (`Blocked` with the status or the challenge page signature), never a blind retry loop.

Rules that apply on every rung:

- Per-host minimum gap + jitter, defaults in ARCHITECTURE.md. No parallel requests to one host.
- Honest, normal browser headers and language; no rotating proxies, no CAPTCHA solving. If a store puts a CAPTCHA in
  front of a product page, the item becomes `Broken` with a clear message and the user opens the page by hand.
- Cache conditional headers (`ETag`/`If-None-Match`) where the store honours them.

### Mercado Livre

Prefer the official API over scraping. Confirmed in S1/S2 (spikes.md): product pages redirect anonymous visitors to a login
wall on every rung, and the API answers 401/403 without an OAuth token; creating an app is free. **To verify in spike S4:** which endpoints work with an app token, and the per-user setup (each person
creates their own app, or the author's app is shared, which has terms-of-use implications for sharing).

## Flights (`source-flights`, Phase 6)

Candidates, best first. All need a spike before any is chosen.

| Source                         | Pros                                    | Cons                                                          |
| ------------------------------ | --------------------------------------- | ------------------------------------------------------------- |
| Google Flights, read directly  | Real prices, free, user's own IP        | No official API; internal format can change and break us      |
| Travelpayouts (Aviasales data) | Free API, good coverage for Brazil      | Cached prices from other users' searches, not live            |
| SerpAPI (Google Flights)       | Stable, official                        | ~100 free searches/month: a few routes at most                |
| Amadeus self-service           | Official                                | Quota, patchy low-cost coverage, check it still takes signups |

Skyscanner and Kiwi require partner access and are out.

Design points:

- **Flexible dates:** an item holds a *window*, and the check records the cheapest day found. This multiplies requests,
  so flights use a longer interval (12 h default), a hard cap per check, and the same per-host limiter.
- **Alert on trends, not only a fixed price:** prefer `DropPercent` against the last 14 days or `NewLow`.
- **Fallback chain:** the item's source list is ordered (e.g. Google Flights, then Travelpayouts). When the first returns
  `Blocked`/`PriceNotFound`, the next is tried and the observation records which source answered.
- Built-in Google Flights price tracking is free and unlimited. Baixou's reason to exist for flights is one place for
  everything plus custom rules; if the spike fails, using Google's own alerts is a fine outcome.

## Spikes (decide feasibility before building)

| #   | Question                                                                                       | Done when                                                              |
| --- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| S1  | Can JSON-LD give the price for the stores the users actually use (author's and brother's list)? | A table: store → rung needed → price found, from a real run on a real IP |
| S2  | Does a Rust impersonating client pass the stores that block rung 1?                            | Same table, rung 2 column filled, or a documented failure              |
| S3  | Can we read Google Flights for one real route, and how stable is the format?                   | A parsed fare for one route, with the fragility noted                  |
| S4  | Mercado Livre API: which endpoints and what auth work, and what each user must set up?         | A working call and the setup steps written down                        |
| S5  | Does the tray icon + autostart work on the author's desktop environment and on Windows?        | Checked by hand on both                                                |

Record each result in [spikes.md](spikes.md) and update `PLAN.md`. A local **fake store** (`scripts/fake-store`) serves
pages with JSON-LD and scripted behaviour (price changes, 403, CAPTCHA page, missing price, redirect) so the pipeline and every
health state can be tested without touching real stores.
