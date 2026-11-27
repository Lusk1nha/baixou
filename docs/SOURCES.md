# Price sources

Everything here is **hypothesis until its spike passes** (see the end of this file). Stores and flight providers change
without notice, so the design assumes every source can break and says what happens when it does.

## Port

```rust
trait PriceSource {
    fn supports(&self, kind: &WatchKind) -> bool;
    async fn fetch(&self, kind: &WatchKind) -> Result<Observation, SourceError>;
}
```

`SourceError` is typed: `Blocked`, `Timeout`, `PriceNotFound`, `Unavailable` (out of stock is a valid observation,
not an error), `Unauthorized`, `Network`.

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

Prefer the official API over scraping. The public endpoints have required an OAuth token in recent times; creating an
app is free. **To verify in spike S4:** which endpoints work with an app token, and the per-user setup (each person
creates their own app, or the author's app is shared, which has terms-of-use implications for sharing).

## Flights (`source-flights`, Phase 7)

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

Record each result in this file (replace the question with the finding) and update `PLAN.md`.
