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

| Outcome         | Detected by                                                                  | Shown as                                      | Counts as failure |
| --------------- | ---------------------------------------------------------------------------- | --------------------------------------------- | ----------------- |
| `Read`          | JSON-LD, embedded state or API gave a valid price                            | Updated, "seen 2 h ago"                       | no                |
| `OutOfStock`    | The page or API says unavailable                                             | Out of stock, "we'll tell you when it's back" | no                |
| `Blocked`       | 403/429, a challenge or CAPTCHA page signature                               | Blocked                                       | yes               |
| `PriceNotFound` | Page loaded (200) but no price could be extracted                            | Price not found                               | yes               |
| `Gone`          | 404/410, or redirected to a home or a different product (SKU/title mismatch) | Link no longer valid                          | yes               |
| `Network`       | Timeout or connection error **while the connectivity probe passes**          | Store unreachable                             | yes               |
| `Suspicious`    | The sanity policy rejected a read (jump of more than ~40%)                   | Nothing yet; re-checked soon                  | no                |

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

Every extractor also returns the **identity** the page gives away for free: `gtin8/12/13/14` (and the `ean` of VTEX
stores), `brand`, `mpn`, `sku`, the store's title and seller. Phase 3 stores it on the offer; Phase 6 uses it to find the
same product elsewhere. A GTIN is kept only if its check digit is valid: Samsung's JSON-LD carries both
`"gtin": "00014872"` (its internal SKU, invalid) and `"gtin": "8806099027193"` (the real EAN-13).

### Which price we store

Brazilian stores show several prices for one product (S1: Kabum's JSON-LD `price` is the Pix price, its `oldPrice` is
another; Samsung shows an `Offer` and a cheaper `AggregateOffer.lowPrice`). To compare stores fairly, every extractor
follows one rule: **`price` is the lowest price anyone can pay for one new unit, in stock, today** (Pix/cash included);
the card/list price goes in `list_minor` when the page shows it. Instalments ("12x sem juros") are not a price. **Shipping
is not included** (it depends on the CEP and usually needs a cart); the person can type it per store, and only the comparison between stores uses it (D26).

### The fetch ladder (anti-block)

Start at the cheapest rung and move up **per host**, only when the host blocks:

| Rung | Fetcher                         | Cost              | Notes                                                        |
| ---- | ------------------------------- | ----------------- | ------------------------------------------------------------ |
| 1    | Plain HTTP client (`wreq`)      | lowest            | Fine for stores without bot protection (Kabum, Samsung)      |
| 2    | Browser-impersonating client    | low               | Matches the Chrome TLS/HTTP2 fingerprint (candidate: `wreq`) |
| 3    | Hidden webview window           | medium            | Tauri's own webview loads the page: a real engine, real JS   |
| 4    | Sidecar with a headless browser | high, last resort | Only if rung 3 is not enough; adds a bundled binary          |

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

## Same product, other stores (discovery, Phase 6)

The user pastes one link; Baixou finds the same product in the other stores they use and, once the user confirms, watches
all of them as **offers of one item** (D15). The goal is the cheapest place to buy, without the user searching store by store.

The hard part is not searching, it is **knowing two listings are the same product**. "PS5 Slim Digital + 2 jogos", "PS5
Slim Digital", "PS5 Slim mídia física" and "Controle DualSense para PS5" all come back for the same query. A wrong match is
worse than no match: it shows a fake low price and can fire a false alert. So the design is precision first: identifiers
before text, hard vetoes before scores, and the user confirms before anything is watched (D16).

### Pipeline

```
seed offer (pasted link, already read)
  └─▶ identity: validated GTIN · brand · MPN · title attributes          (from the extractor, free)
        └─▶ queries, best first: GTIN → "brand MPN" → cleaned title       (stop at the first that finds a "same")
              └─▶ PriceSource::search per store, through Polite + CircuitBreaker
                    └─▶ candidates (url, title, price, gtin?, seller?)
                          └─▶ matching policy: identifiers → vetoes → score → same | probable | different
                                └─▶ probable only: optional MatchJudge (AI) → same | variant | different + reason
                                      └─▶ review card: user accepts / rejects → accepted become offers
```

### 1. Identity

From the seed page's JSON-LD and embedded state: GTIN (check digit validated, normalised to GTIN-14 for comparison), brand,
MPN, and **attributes parsed from the title** by a small, tested normaliser:

| Attribute     | Examples parsed                                      | Why it matters                              |
| ------------- | ---------------------------------------------------- | ------------------------------------------- |
| Capacity      | `825GB`, `1TB`, `256 GB`, `2 TB`                     | Different storage is a different product    |
| Edition/media | `digital`, `mídia física`, `standard`, `pro`, `slim` | PS5 Digital ≠ PS5 with disc drive           |
| Bundle        | `+ 2 jogos`, `kit`, `combo`, `com controle extra`    | A bundle is not the bare product            |
| Quantity      | `2 unidades`, `pack com 3`, `x2`                     | Price is per pack, not per unit             |
| Condition     | `usado`, `recondicionado`, `vitrine`, `open box`     | Not comparable with new                     |
| Voltage       | `110V`, `127V`, `220V`, `bivolt`                     | Same model, different product for the buyer |
| Size / colour | `55"`, `polegadas`, `preto`, `branco`                | Variant of the same model                   |
| Model codes   | `HW-Q600H`, `CFI-2014`, `SM-S921B`                   | The strongest signal after a GTIN           |

Text is normalised first: lowercase, accents stripped, units joined (`825 gb` → `825gb`), store noise removed ("frete
grátis", "lançamento", "promoção", "original", "lacrado", "com nf").

### 2. Search per store

Each store's adapter knows its search (built in Phase 6), cheapest and most exact first:

- **VTEX stores** (many Brazilian shops, Samsung among them): the public catalog API searches **by EAN**. Verified:
  `GET shop.samsung.com/br/api/catalog_system/pub/products/search?fq=alternateIds_Ean:8806099027193` → 200, exactly the
  soundbar, with price and stock. Without an EAN (a Kabum page has none), the cleaned title goes to the same API as a
  full-text search (`ft=`, spaces as `%20`: it answers 400 to `+`); it lists bundles too, which the vetoes discard. One
  adapter serves every VTEX store; adding a store is adding its host.
- **Stores with their own search page** (Kabum, Amazon): the search results page, read like a product page (same fetch
  ladder and rung per host), with a per-store parser for the result list. S6 measured it: Amazon finds the exact product
  by EAN; Kabum does not index EAN, so it is searched by model code, then by cleaned title. Searching Amazon by model code
  returns mostly accessories. **Since 2026-11-28 Amazon's search answers an Akamai interstitial (`bm-verify`) at rungs 1
  and 2**, read as `Blocked { challenge }` and skipped (D7); its product pages still read at rung 1.
- **Mercado Livre:** the API's search, if S4 gives a token. Until then its links are refused without a request
  (`Blocked { unsupported_store }`, worded "essa loja ainda não funciona no Baixou").
- **Magazine Luiza, Casas Bahia:** not searched. Both answer search pages with an Akamai block at rungs 1 and 2 (spike S6b);
  getting past it means solving a challenge, which D7 rules out.
- **Any other store (generic search, S7):** a store with no adapter is still searched when it can be: the home page says
  where its search is (schema.org `SearchAction`, also inside script payloads, or a `<form>` that searches), the results
  page gives product links (`/produto/`, `/p`, long numbers) ranked by the words they share with the query, and the best
  four are read like pasted links (JSON-LD). A barcode or model-code query keeps only the pages that show it, so a
  generic hit can be `same`. One search is up to six polite requests (the host gap between each). Searched: the stores the
  person already watches (any host) and Terabyte, Carrefour and Pichau. Not searched: stores with a manual search (below).
  Pichau renders its results in script: the product pages are quoted root paths (`"/ssd-kingston-nv3-1tb-…"`) with no `href`, taken when the query has words to match them against, and its search address is known (`searched_with`), so no home request. The recipe of the others is kept in memory per host.
- **Stores that block the app (manual search):** Amazon, Mercado Livre, Magazine Luiza and Casas Bahia get a button that
  opens the store's own search page for the product in the browser; the person pastes the link, or types the price.
- **Pelando (D29, S8):** community deals. Searched at rung 1 by free text (`/busca/<text>`); each live or expired promotion's
  store link becomes a candidate (short links and Mercado Livre dropped), read in the store itself on accept. Never a price
  source. Also a "Ver no Pelando" button. Turned off in Settings → Pelando.
- **Aggregator (optional, later):** Google Shopping through SerpAPI covers stores without an adapter, at ~100 free
  searches/month. Only if per-store search leaves real gaps.

Each search is capped (first page, top 10 results), and goes through the same per-host gap, jitter and circuit breaker as
checks. A store that blocks searches is skipped for that run, not retried.

### 3. Matching policy (deterministic, in `watch/domain/matching`)

Applied to each candidate against the item's identity, in order:

1. **Same GTIN** (both valid) → `same`. Different valid GTINs → `different`, except when the brand and MPN are equal (stores
   sometimes use a box or regional GTIN) → `probable`.
2. **Same brand + MPN** (normalised: `HW-Q600H/ZD` ≈ `HWQ600H`) → `same`, unless a veto applies.
3. **Vetoes** → `different`, with the reason code: conflicting capacity, edition/media, voltage, quantity; candidate is a
   bundle and the item is not (or the reverse); candidate is used/refurbished; candidate is an accessory ("compatível
   com", "capa", "suporte"; the word "para" alone is not enough, marketing titles use it). Capacity is the biggest size
   a title states (1TB ≠ 2TB, 1TB = 1024GB), voltage understands "bivolt", and a different model number (`S25` ≠ `S26`,
   `PS4` ≠ `PS5`) or hyphenated model family (`AFN-40` ≠ `AFD-40`) is a conflict too.
4. **Price sanity:** candidate price below 50% or above 160% of the item's best price → at most `probable` (usually an
   accessory, a bundle or a marketplace oddity).
5. **Score** the rest: token similarity of the cleaned titles weighted by rarity (model codes and numbers weigh most,
   "console", "sony" weigh little), plus brand equality. High score → `probable`; low → `different`, unless both titles
   carry the same model-code-like word (`SNV3S`), which keeps a buried match as `probable`.

A candidate is only `same` from an identifier (GTIN or brand + MPN). **Title similarity alone never says `same`**, only
`probable`. Every verdict carries its reason codes, shown to the user in plain words ("mesmo código de barras", "1TB em
vez de 825GB").

### 4. Where AI helps (optional, D16, D22)

Only in the gray zone: `probable` candidates, which rules cannot settle (two titles that differ in wording, a missing
model code, a regional variant). An LLM reads the two titles, the brand, model code and seller (not the prices, see below), and answers
`same | variant | different` with a one-line reason in pt-BR. It never sees anything about the user, only product listings.

- Behind the `MatchJudge` port (`judge-llm`), with a deterministic fake for tests and `dev:web`. Off by default. Any
  OpenAI-compatible chat endpoint works (D22): the suggested one is **Ollama on the user's own machine**
  (`http://localhost:11434/v1`, free, offline, no key), or a hosted one (Groq, OpenRouter, Gemini) with the user's key.
  Settings → "Comparar com IA" lists the endpoint's models (`GET /models`) and turns it on with the chosen one. Without it,
  `probable` candidates are simply shown for the user to decide.
- A few hundred tokens per pair. On a CPU the first question loads the model (tens of seconds), the next ones take about
  a second. Opinions are saved per item and candidate URL, so a pair is never judged twice.
- The AI can tick (`same`) or leave unticked a `probable` one, never override a veto or an identifier match, and the user
  still confirms.
- Measured on the 11 S6 candidates the policy leaves `probable` (10 truly the same product, 1 not;
  `cargo test -p judge-llm --test live -- --ignored --nocapture`, temperature 0, same result on repeat runs):
  `qwen2.5:7b` called 7 of the 10 "same", `phi3` 3, `qwen2.5:3b` 1; none gave a false "same". Settings suggests
  `qwen2.5:14b` since 2026-11-28 (~9 GB, ~12 GB of free memory, ~1.6 s per pair on this CPU after loading; measured
  below), with the 7B one (~5 GB) for machines with less memory. **Prices are left out of the
  question**: the policy already judged them, and with prices the 7B model called most true matches different (2 of 10).
  Small models still invent differences (a colour only one title states). The set is small (one true "different"):
  every wrong opinion seen in use becomes a case in it. Rerun on 2026-11-28 with the owner's own products (21 probable
  pairs, 4 truly different): 12 of 17 same, no false same (spikes.md).
- **It learns the person's taste (D30):** each question carries the person's 3 latest accepts and 3 latest discards of
  probable results (`candidates`, nothing new stored) as a reference list in the instructions, never as earlier answers
  (a small model copies those). Measured: 13 of 17 instead of 12 with the 7B model, **16 of 17 with `qwen2.5:14b`**
  (12 without examples), never a false same. A stricter prompt ("compare only what both titles state") was tried and
  made both models worse (7B 7/17, 14B 10/17), so the instructions stayed.
- The review card shows the AI's reason only when it leaves a result unticked (`variant`, `different`); a `same`
  opinion shows its label, with the reason on hover, because small models' "same" reasons are filler and sometimes
  name a value no title states.
- The second use, later: rewriting a noisy title into a good search query when GTIN and MPN are missing.

### Learning from accepted offers

A store's page often gives away what the first one did not (Terabyte and Carrefour show the GTIN and model code, Kabum
does not). When an added or accepted offer teaches the item a GTIN or model code it lacked, the other stores are searched
again in the background with it (never replacing an identifier the item already has).

### 5. The user decides, and Baixou learns

- `same` candidates come pre-ticked in the review card, `probable` unticked with their reason, `different` hidden behind
  "ver descartados". Nothing becomes an offer without a click (trigger to revisit in D16).
- Rejected candidates stay in `candidates` and are **never suggested again** for that item. Accepted ones become offers
  with `origin = found`.
- Accepted and rejected pairs are the test set: saved candidates become fixtures for the matching policy's tests, so every
  wrong verdict found in use becomes a regression test.

### When discovery runs

On adding an item (after the first read, in the background, never blocking the add), on "Procurar em outras lojas" from the
item page, and once a week per active item. Never on every check: offers are checked, the search is not repeated.

## Flights (`source-flights`, Phase 7)

Candidates, best first. All need a spike before any is chosen.

| Source                         | Pros                               | Cons                                                          |
| ------------------------------ | ---------------------------------- | ------------------------------------------------------------- |
| Google Flights, read directly  | Real prices, free, user's own IP   | No official API; internal format can change and break us      |
| Travelpayouts (Aviasales data) | Free API, good coverage for Brazil | Cached prices from other users' searches, not live            |
| SerpAPI (Google Flights)       | Stable, official                   | ~100 free searches/month: a few routes at most                |
| Amadeus self-service           | Official                           | Quota, patchy low-cost coverage, check it still takes signups |

Skyscanner and Kiwi require partner access and are out.

Design points:

- **Flexible dates:** an item holds a _window_, and the check records the cheapest day found. This multiplies requests,
  so flights use a longer interval (12 h default), a hard cap per check, and the same per-host limiter.
- **Alert on trends, not only a fixed price:** prefer `DropPercent` against the last 14 days or `NewLow`.
- **Fallback chain:** the item's source list is ordered (e.g. Google Flights, then Travelpayouts). When the first returns
  `Blocked`/`PriceNotFound`, the next is tried and the observation records which source answered.
- Built-in Google Flights price tracking is free and unlimited. Baixou's reason to exist for flights is one place for
  everything plus custom rules; if the spike fails, using Google's own alerts is a fine outcome.

## Spikes (decide feasibility before building)

| #   | Question                                                                                                       | Done when                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| S1  | Can JSON-LD give the price for the stores the users actually use (author's and brother's list)?                | A table: store → rung needed → price found, from a real run on a real IP                                             |
| S2  | Does a Rust impersonating client pass the stores that block rung 1?                                            | Same table, rung 2 column filled, or a documented failure                                                            |
| S3  | Can we read Google Flights for one real route, and how stable is the format?                                   | A parsed fare for one route, with the fragility noted                                                                |
| S4  | Mercado Livre API: which endpoints and what auth work, and what each user must set up?                         | A working call and the setup steps written down                                                                      |
| S5  | Does the tray icon + autostart work on the author's desktop environment and on Windows?                        | Checked by hand on both                                                                                              |
| S6  | Can we find the same product in the users' other stores by GTIN/MPN, and how often does matching get it right? | Per store: search works by GTIN / MPN / title; on ~10 real items, the policy's same/probable/different vs. the truth |

Record each result in [spikes.md](spikes.md) and update `PLAN.md`. A local **fake store** (`scripts/fake-store`) serves
pages with JSON-LD and scripted behaviour (price changes, 403, CAPTCHA page, missing price, redirect) so the pipeline and every
health state can be tested without touching real stores.
