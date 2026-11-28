# Spike results

Findings from the spikes listed in [SOURCES.md](SOURCES.md#spikes-decide-feasibility-before-building). Throwaway code is fine;
the finding written here is what lasts. Each entry: date, what was tried, result, decision.

| #   | Question (short)                                  | Result  |
| --- | ------------------------------------------------- | ------- |
| S1  | JSON-LD price on the users' real stores           | 2026-11-27: 2 of 4 stores at rung 1 (Kabum, Samsung); Amazon needs rung 2 + its own extractor; ML blocks |
| S2  | Rust impersonating client against blocking stores | 2026-11-27: `wreq` (Chrome emulation) passes Amazon; ML still asks for login |
| S3  | Reading Google Flights for one real route         | 2026-11-28: yes at rung 1; every fare of GRU→SSA, GRU→Calama and GRU→Rome parsed from the accessibility labels (GRU→SSA equal to the browser) |
| S4  | Mercado Livre API: endpoints, auth, user setup    | partial: every endpoint tried needs an OAuth token; app setup not done yet |
| S5  | Tray + autostart on the author's desktop and Windows | partial: on Manjaro GNOME/Wayland the tray registers with AppIndicator and desktop notifications arrive (D-Bus captured, 2026-11-27); autostart and Windows not tried yet |
| S6  | Same product in other stores: search + matching   | 2026-11-27: Amazon finds by EAN (6/6), Kabum only by model code or title; the policy made 0 false "same" on 59 candidates. S6b (2026-11-28): Magazine Luiza and Casas Bahia block search at rungs 1–2 (Akamai), unsupported |
| S7  | Search on any store with no adapter               | 2026-11-28: a generic search works on 3 of 7 stores tried at rung 2 (Terabyte, Pichau, Carrefour): template from the home page, product links from the results, price and GTIN from each product page's JSON-LD. No store had an `ItemList` |

## Store table (S1/S2)

| Store | Rung that works | Price found via | Notes |
| ----- | --------------- | --------------- | ----- |
| Kabum | 1 | JSON-LD `Product.offers.price` (4289, BRL, InStock) | `price` is the cash/Pix price; `__NEXT_DATA__` also has `oldPrice` 4649.07 and `priceWithDiscount`. Page 24 KB, 0.2 s |
| Samsung Shop (VTEX) | 1 | JSON-LD, two `Product` blocks | One `Offer.price` 2699.00 and one `AggregateOffer.lowPrice` 2564.05: the extractor must pick one rule and keep it (proposal: lowest in-stock offer). The "captcha" match is only the reCAPTCHA asset, not a challenge |
| Amazon.com.br | 2 | No JSON-LD; buy-box JSON in `#twister-plus-buying-options-price-data` (`priceAmount` 4499.00) | Rung 1 gets a 3.9 KB "Continuar comprando" bot page with status **200** (detect by signature, not status). Rung 2 (`wreq` Chrome137) gets the full 1.7 MB page in 2 s. Needs a tiny per-store extractor. Tracking query params dropped; `/dp/<ASIN>` is enough |
| Mercado Livre | none | - | Rungs 1 and 2, and a real browser without login, all redirect (302) to `/gz/account-verification` ("acesse sua conta"). Both `/up/MLBU…` and `produto.mercadolivre.com.br/MLB-…` URLs. Options: official API with an OAuth app (S4), or rung 3 with the user's own logged-in webview session. Phase 3 live run: with redirects followed, one rung-2 request got the product page (title, image) but no price in JSON-LD; the next got the login wall again: inconsistent, still unsupported |

**Method.** Real run from the author's residential IP (Manjaro, 2026-11-27): one GET per page with honest Chrome headers and
`Accept-Language: pt-BR`, 2–3 s apart. Rung 1 was `curl`; rung 2 a throwaway `wreq 6.0.0-rc.31` + `wreq-util 3.0.0-rc.14`
binary (`Emulation::Chrome137`, no redirect following, no cookies kept).

**Decision for Phase 3.** Build rungs 1 and 2 (`reqwest` + `wreq` in `source-store`), the JSON-LD extractor, an Amazon
buy-box extractor, and block detection by page signature (Amazon answers its bot page with 200). Rungs 3–4 are not needed
for these stores. Mercado Livre waits for S4 (API app) or a later rung-3 spike with a logged-in webview.

## S4 — Mercado Livre API

2026-11-27, no token: `GET /items/MLB8017054180` → 403 `PA_UNAUTHORIZED_RESULT_FROM_POLICIES`; `GET /items?ids=…` → 401;
`GET /user-products/MLBU5910099497` → 401 "Missing access token". So an app token is required for reads. Still open: create
an app, confirm which endpoint gives the price for an `MLBU` (user product) link, and what each user must set up.

**Docs read (2026-11-28, developers.mercadolivre.com.br, in a browser: the page answers 403 to a plain fetch).**
- **Creating an app is no longer self-service:** "Crie uma aplicação" sends the owner through a request form, "aprovação pode
  levar até 10 dias", then the DevCenter opens. Use the account of whoever owns the solution; a legal entity is recommended.
- **Only two grant types exist: `authorization_code` and `refresh_token`** (`unsupported_grant_type` lists exactly those). No
  `client_credentials`, so there is no app-only token: a real Mercado Livre user must authorize the app once.
- Flow: open `auth.mercadolivre.com.br/authorization?response_type=code&client_id=…&redirect_uri=…&state=…` (PKCE optional:
  `code_challenge`, `S256`), then `POST https://api.mercadolibre.com/oauth/token` with the code. The `redirect_uri` must match
  the registered one exactly and cannot vary (the docs' example is `https://localhost.com/redirect`; whether a loopback
  `http://127.0.0.1:port` is accepted is not stated). The authorizing user must be the account's admin, not an operator.
- **Tokens:** access token 6 h (`expires_in: 21600`), scopes `offline_access read write`; the refresh token lasts 6 months and
  is **single use** (each refresh returns a new one, only the last works); a token also dies after 4 months without any call,
  a password change, a secret change or a revoked permission.
- **Search:** the "Busca de itens" page documents `/sites/SITE_ID/search` only by `seller_id` or `nickname` (both with a
  Bearer token); keyword search (`q=`) is not documented there. Catalog search is `GET /products/search?status=active&site_id=MLB&q=…`
  (or `product_identifier=` for a GTIN), with a token. Multi-item reads moved to `/items/bulk?ids=` (migrate by 2026-10-25).
- IP allowlist management exists but is only for whitelisted integrators; a 403 can also come from a blocked IP.
- Not stated by the pages: whether `GET /items/{id}` of another seller's item, or `/user-products/MLBU…`, answers with a user
  token; rate limits; terms for a personal app. The spike must answer those with a real token.

**Passengers (2026-11-28).** Google's natural-language query ignores them: `for 2 adults`, `with 2 adults` and `px=2` all
answered the 1-adult page or the home page. The real parameter (`tfs`) is a base64 protobuf that needs airport codes, and the
watch keeps place names (S3: `to CJC` fails). So the page is read for 1 adult and the fare is multiplied by the adults
(`source-flights::for_passengers`); a party can pay more when the cheap seats run out. **Revisit when** a watch's party size
matters enough to build the `tfs` request (airport codes resolved from the place names).

## S6 — Same product in other stores

2026-11-27, from the author's residential IP, one request every 10 s (36 in all), rung 1 for Kabum and Samsung, rung 2
for Amazon. The author's database had no items yet, so the set is **6 real products with a known identity** taken from
Samsung's VTEX catalog (3 Galaxy Buds, the HW-Q600H soundbar, 2 monitors), searched at Kabum and Amazon by EAN, by model
code (MPN) and by title. Candidates (top 6 non-ad results per search) were labelled by hand and saved as
`crates/watch/tests/fixtures/s6-candidates.json`, the test set for the matching policy (Phase 6, step 3).

**Identity at the seed.** Samsung (VTEX) gives an EAN for every product, but its `productReference` is often the EAN
again, not the model code, and **bundles have their own EAN** ("S26 + Buds Core"). The same product exists with a Korean
(880…) and a Brazilian (789…) EAN. Kabum's product page has **no GTIN and no MPN** in JSON-LD (only its own `sku`); the
model is only in the free-text spec ("Modelo: CFI 2114B"). Amazon's page has neither in the buy-box data.

| Store | By EAN | By model code | By title |
| ----- | ------ | ------------- | -------- |
| Samsung (VTEX API) | exact (`fq=alternateIds_Ean:`) | - | `ft=` works, returns bundles too |
| Kabum (`/busca/<q>`, `__NEXT_DATA__` list) | **0 of 6** (not indexed) | 4 of 5 found; also returns neighbours (Q800H for Q600H, Buds4 Pro for SM-R630) | first result right on both monitors, then variants (32", 34", OLED, 100 Hz) |
| Amazon (`/s?k=`, rung 2, no bot page) | **6 of 6**, exact product first | mostly accessories ("estojo para SM-R630", ear tips) and ads | right product among ads and variants |

**Matching policy (SOURCES.md, rules 1–5) on the 59 candidates**, a throwaway implementation: identifiers (model code in
the title, or a hit from an EAN search), vetoes (accessory words, bundle, conflicting inches / Hz / resolution / channels /
OLED, a conflicting model code), price sanity (outside 50–160% of the seed → at most `probable`), title score.

| Truth \ verdict   | same | probable | different |
| ----------------- | ---- | -------- | --------- |
| same product (20) | 10   | 10       | 0         |
| different (39)    | 0    | 1        | 38        |

No false `same`, no true product lost. The one wrong `probable` is "Odyssey G5 32," where the title has no inch unit.
Lessons for the real normaliser: synonyms (`full hd` = `fhd`) cost one miss in the first run; a model code matches with
a regional suffix (`SM-R420` ≈ `SM-R420N`) and must conflict on the family (`SM-R640` ≠ `SM-R630`); a missing unit
(`G5 32`) is a gap. Kabum results are often **marketplace sellers** (TRUEX, GIGANTEC, Fast Shop, Magalu) with prices up to
2× the seed: price sanity caught them as `probable`, and the offer must show the seller.

**Decision for step 3.** Search order per store: Amazon by EAN first (precise), Kabum by model code then by cleaned
title (it has no EAN), VTEX stores by EAN. Never search Amazon by model code alone (accessories). The policy as designed
holds; build it in `watch/domain/matching` with this fixture as its first test. Not tried: Magazine Luiza, Casas Bahia,
Mercado Livre (blocked, S4), and the author's own items (none saved yet): rerun on them when there are some.

**Follow-up (2026-11-28): EAN at Kabum and model code at Amazon, decided from the table above, not built.** Kabum answers
an EAN search with nothing (0 of 6 not indexed, and its pages carry no GTIN to search with), and Amazon answers a model
code mostly with accessories and ads, which the policy would veto one by one while each search still costs a polite request.
Amazon by EAN (6 of 6) and by title (the right product among variants) already find what a model search would. **Revisit
when** S6 on the people's own products shows a miss that only a model search would have found.

## S3 — Google Flights

2026-11-28, from the author's residential IP, 4 requests at least 10 s apart (3 with `curl` and Chrome headers, one in a
browser to compare). Route GRU → SSA, 27 Jan 2027, 1 adult, economy; the users' own routes not tried yet.

- **URL:** `https://www.google.com/travel/flights?q=Flights to SSA from GRU on 2027-01-27 oneway&hl=pt-BR&gl=BR&curr=BRL`
  (round trip: `… on 2027-01-27 through 2027-02-03`). The natural-language `q` is undocumented but needs no protobuf
  `tfs` parameter.
- **Rung 1 works:** 200, 2.5 MB, 0.6–1.5 s, no consent page from a Brazilian IP, three reads in a row all passed. The
  results are server-rendered: no JavaScript needed. (The browser was sent through a `sgsync` "Verifying…" step first;
  plain requests were not.)
- **Where the fares are:** each flight has an accessibility label in plain pt-BR: `A partir de 315 Reais brasileiros. Voo
  direto da Gol. Sai do aeroporto … às 22:05 … chega … às 00:25 …` (round trip: `Preço total a partir de 650 Reais
  brasileiros, ida e volta. …`; some add `Operado por …`). A throwaway parser read price, airline, stops and times of all
  18 one-way flights (17 round trip) with nothing left unparsed. Cheapest R$ 315 (Gol), the same as the browser showed;
  a second read 30 s later gave identical results.
- **Second signal:** each flight also has a `data-gs` base64 blob (a protobuf) holding its flight numbers (`G31486|G31951`,
  `LA3548`) and the currency: a stable identity for a flight, and a fallback if the labels' wording changes.
- **Google's own verdict:** the page says `Os preços estão baixos no momento (R$ 116 mais barato que o normal para a
  pesquisa)` when it has one (shown for the one-way search, not for the round trip). A free trend signal for alerts.
- **Fragility:** the labels are UI text (wording or language can change, so `hl=pt-BR` is fixed and the parser fails
  loud on a label it cannot read, as `PriceNotFound`); the `q` parameter is undocumented; Google may start answering plain
  requests with the verify step the browser got. No date grid in the HTML: a window of N days costs N requests.

**Decision for Phase 7.** Read Google Flights directly at rung 1 through the same `Polite` gap and circuit breaker as
stores: one request per date in the window, a window capped at 7 days, 12 h between checks. Parse the accessibility
labels, keep `data-gs` flight numbers as identity, store Google's "baixos/típicos/altos" verdict with the read. The
Travelpayouts fallback is not built until Google blocks plain requests for a real route (trigger, to go into DECISIONS
when the flights source is built). Next: a saved page as a fixture for the parser tests.

**The users' routes** (same day, 3 more requests, 12 s apart):

| Route (round trip)                    | Query that worked                         | Flights read | Cheapest                       | Google's verdict                         |
| ------------------------------------- | ----------------------------------------- | ------------ | ------------------------------ | ---------------------------------------- |
| GRU → Calama, 4–10 Feb 2027           | `to Calama from GRU` (`to CJC` failed)    | 6, all LATAM, 1 stop | R$ 3.206; leaving after 19h: R$ 3.212 (19:30) | `Os preços estão normais`         |
| GRU → Rome, 12–26 May 2027 (dates as a sample; the user has not picked any) | `to FCO from GRU` | 7, incl. `LATAM e Vueling` | R$ 4.905 (Air Europa, 1 stop) | `baixos no momento (R$ 745 mais barato…)` |

**A window, for real:** GRU → Rome in October 2027, 10 days, as early as possible: 7 round-trip reads (leaving 1–7 Oct,
back 10 days later), 12 s apart, all 200, 62 flights, nothing unparsed, no block.

| Leaves | Back  | Flights | Cheapest                          | Verdict       |
| ------ | ----- | ------- | --------------------------------- | ------------- |
| 1 Oct  | 11 Oct | 9      | R$ 5.364 (Iberia, 1 stop, 14:10)  | normais       |
| 2 Oct  | 12 Oct | 12     | R$ 5.680 (Iberia, 1 stop, 19:30)  | normais       |
| 3 Oct  | 13 Oct | 10     | R$ 5.680 (Iberia, 1 stop, 19:30)  | normais       |
| 4 Oct  | 14 Oct | 8      | R$ 5.314 (British Airways, 1 stop) | none shown   |
| 5 Oct  | 15 Oct | 6      | R$ 5.680 (Iberia, 1 stop)         | normais       |
| 6 Oct  | 16 Oct | 7      | R$ 5.364 (Iberia, 1 stop, 19:30)  | normais       |
| 7 Oct  | 17 Oct | 10     | R$ 5.954 (Royal Air Maroc)        | normais       |

The cheapest day (4 Oct) is only R$ 50 below the earliest one (1 Oct). The user prefers early dates, so "cheapest in the
window" alone would pick a worse trip: the flight item should prefer the earliest date within a small margin of the
window's cheapest, and show the whole window, not one number.

- **A small airport's code may not be understood:** `to CJC` answered 200 with Google Flights' home page (title `Encontre voos
  baratos…`, no fares); `to Calama` worked. The item keeps a place name for the query, and a page without the
  `de <origem> a <destino>` title is `PriceNotFound`, never "no flights".
- **Time of day is ours to filter:** labels carry departure and arrival times (arrival may be the next day), so "leaving
  after 19h" is a filter over the parsed flights, not a query parameter.
- **Google's verdict has three words** (`baixos`, `normais`, `altos`), split by markup from `Os preços estão`; only
  `baixos` comes with an amount.

## S6b — Magazine Luiza and Casas Bahia search

2026-11-28, from the author's residential IP, one request per store and rung, 11 s apart (4 in all), searching
`galaxy buds3 pro`:

| Store | Rung 1 (plain) | Rung 2 (`wreq` Chrome emulation) |
| ----- | -------------- | -------------------------------- |
| Magazine Luiza (`/busca/<q>/`) | 403, `Não é possível acessar a página` (Akamai) | 200, but an Akamai behavioural challenge page (`sec-if-cpt-container`), not results |
| Casas Bahia (`/<q>/b`) | 403 (Akamai) | 403 |

**Decision.** Both stores are unsupported for search: getting past them means solving a bot challenge, which D7 rules
out. Pasting a link by hand stays the way to add them as an offer when their product page can be read. **Revisit when**
a rung 3 (a real webview the user drives) exists, or either store answers plain requests again.

## S7 — Search on a store with no adapter (2026-11-28)

Question: can a store's search be discovered and read with no adapter? Method: the repo's own rung 2 (`ChromeFetcher`,
`wreq`), 11 s between requests, 11 homes, then one search (`ssd nvme 1tb`) in each store that showed a way to search, then
two product pages of the stores that answered. (A first round with curl was inconclusive: most stores blocked it.)

**1. Finding how a store searches (home page).**

| Store | Home | Search template |
| ----- | ---- | --------------- |
| Casas Bahia | 200 | `SearchAction` `/{strBusca}/b` |
| Terabyte | 200 | `SearchAction` `/busca?str={q}` |
| Americanas | 200 | `SearchAction` `/s/?q={q}` |
| Pichau | 200 | `SearchAction` `/search?q={q}`, but inside the page's script payload, not a `ld+json` block |
| Kabum, Carrefour | 200 | none, but the `<form action="/busca">` |
| Fast Shop, Kalunga, Samsung | 200 | none found |
| Amazon, Magazine Luiza | 202 / 200, 2 KB | challenge page |

**2. Reading the results page.**

| Store | Search | Result |
| ----- | ------ | ------ |
| Terabyte | 200 | 300 `/produto/<id>/<slug>` links, 75 prices in the text; no JSON-LD list |
| Carrefour | 200 (`/busca?q=` redirects to `/busca/<q>`) | 15 `/produto/<slug>-<id>` links; the VTEX API guess answers 403 |
| Pichau | 200 | 98 prices in the text, product links not in plain `href`s; no JSON-LD list |
| Americanas | 500 | none |
| Casas Bahia | 403 | Akamai, as in S6b |
| Fast Shop | 503 on the VTEX API guess | none |

**3. Reading a product found that way.** Two products each at Terabyte and Carrefour: all four answered 200 with a JSON-LD
`Product` carrying `gtin`, `mpn`, `brand` and `offers.price` (e.g. Kingston NV3 1TB, GTIN 740617344790, 1199.90, InStock).
That is exactly what the existing extractor and matching policy consume.

**Finding.** No store gave a structured results list (`ItemList`, `Product` in the results page), so a "read the results
as JSON-LD" reader would find nothing. What works is two steps: find the search template (`SearchAction` or the form),
take the product links from the results page (the slug is a usable title for pre-filtering), then read the top few product
pages with the code that already exists. That is 1 search + N product reads per store, so it costs N+1 polite requests,
and the title in a slug is lossy. Reached at rung 2: Terabyte, Carrefour, and Pichau's results (links not yet parsed).
Not reached: Amazon and Magazine Luiza (home challenge), Casas Bahia and Americanas (403/500), Fast Shop (VTEX API 503).

**Built (2026-11-28)** in `source-store/src/generic.rs`; run live on Terabyte and Carrefour at rung 2 with `ssd nvme 1tb`: 4 products each, price and title read (Terabyte's title keeps a " | Terabyte" suffix). Pichau's product links are still not read. **Decision.** Build generic search as a fallback behind the per-store adapters (D21), in this order, and only for stores the
user adds: (1) template from `SearchAction` (also inside script payloads) or the home form; (2) product links from the
results (`/produto/`, `/p/`, `-p` patterns, per-host learned) capped at the top 5; (3) read each with the JSON-LD
extractor; (4) store the working recipe per host like `host_profile`, or mark the store "só lê link". Link parsing
needs one more spike on Pichau and on a small Nuvemshop/WooCommerce store before it is trusted. **Revisit when:** a store the
users need answers a search only with a real browser (rung 3).

**Follow-up (2026-11-28, ~12 requests, 11 s apart, `ssd kingston nv3 1tb`).** Pichau's results (1.4 MB, Next.js) list the
products as quoted root paths in a script payload, no `href`, no `ItemList`: the generic search now takes those slugs when
the query has words, and the four pages read with price (R$ 1.352,93 for the 1 TB). Its search address is fixed
(`/search?q={q}`), so no home request. **Kalunga**: search at `/busca/1?q=`, product links `/prod/<slug>/<id>` are fine,
but its home has no form (the search is built by script) and **its product pages carry no JSON-LD** (price only in an
inline JSON), so it needs its own adapter; not registered. **Americanas** answered 200 this time (`/s?q=`) with no
product links in the HTML (rendered by script); **Fast Shop** 404 at the guessed VTEX path; **Girafa** timed out. None
of those three is searched.

## Journey on real stores (2026-11-28)

`cargo test -p baixou --test journey -- --ignored` walked a user's path through the app's use cases on four real
products (Kabum Galaxy Buds3 FE and Odyssey G5 32", Samsung soundbar HW-Q600H, Amazon PS5 bundle), about 60 requests
spread over three runs. Found and fixed:

- **Amazon's search answers an Akamai interstitial (`bm-verify`) part of the time**, at rungs 1 and 2; it was read as
  "not results". Now `Blocked { challenge }` (also Magazine Luiza's behavioural page), skipped without answering it (D7).
- **Products from Kabum found nothing elsewhere** (Kabum pages have no EAN, Samsung searched by EAN only): Samsung's
  VTEX catalog is now searched by title too (`ft=`, spaces as `%20`); the G5 32" and the Buds3 FE were found there.
- **Matching:** a long marketing title made a short exact one look different (Amazon's "Galaxy Buds3 FE, Fone de
  Ouvido, Galaxy AI, Preto" at R$ 538,53 was discarded): the score now also measures the shorter title, when it keeps
  every number of the other. Model-line editions (Pro, FE, Plus, Ultra, Lite, Mini) veto when they differ or only one
  title states one (Buds3 vs Buds3 FE vs Buds3 Pro). "Pacote" is a bundle, and the bundle veto works both ways (the
  PS5 with two games found the same bundle at Kabum and discarded the bare console). The S6 table is unchanged.
- **One store listing the same product three times** came all ticked: the review card ticks the cheapest per store.
- **Mercado Livre** links answered "price not found" after two requests and 10 s: now refused at once, no request,
  worded as an unsupported store.
- A Kabum soundbar read at R$ 2.099,90 while its search result said R$ 3.239,99: the page's own JSON-LD (cash price)
  is right; search prices can be stale, so the page is always read before an offer is added.


## S8 — Pelando as a source of store links (2026-11-28)

Asked: could Pelando (community deals) give discovery, reviews and prices? Read by hand, ~10 requests, rung 1 only.

| Question                           | Finding                                                                                                                                                                                                   |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does a plain request work?         | Yes, 200 at rung 1 (no Chrome emulation, no challenge): home, `/busca/<text>` (the site's own `SearchAction`) and `/d/<slug>` (a deal). `robots.txt` allows them for `*`. Its terms of use were **not** read. |
| Where is the data?                 | Server-rendered, in the `props` of an `astro-island` (`initialQuery`): JSON in Astro's tagged form (`[0, scalar/object]`, `[1, [list]]`). No JSON-LD for results; the deal page has a `DiscussionForumPosting` with comments. |
| What does a result carry?          | `kind` (`promotion` or `discussion`), `title`, `price`, `store.name`, `status` (`active`/`expired`), `temperature`, `commentCount`, `couponCode`, and **`sourceUrl`: the store's product link** (with Pelando's affiliate tag, or a short link such as `a.co`). |
| How good are the links?            | `ssd kingston nv3 1tb` (20 results): Kabum product pages that still exist, Amazon `/dp/`, Shopee, many Mercado Livre. Almost every deal is `expired`, so its **price is old**; the page behind the link usually is not. `ps5 slim`: a mix of discussions and accessories, which the matching policy already vetoes. |
| What is wrong with it as a price?  | A deal price can include a coupon or PIX (`couponCode`), and goes stale in hours. A live deal is a hint, never a reading: alerts need a fresh read from the store (AGENTS.md).                              |
| Reviews?                           | `temperature` and comments exist, but as votes and free text. No rating of the product, nothing structured to match to an item.                                                                          |

Outcome (D29): Pelando is a **discovery** source (links to stores, matched and confirmed like any candidate) and a button to
read its analysis in the browser; never a price source. Noted gaps: short links (`a.co`, `s.shopee`) are skipped; Mercado
Livre links are dropped (unsupported); Magazine Luiza and Casas Bahia links are kept but their pages fail to read (Akamai),
so accepting one asks for a typed price; the review card does not say "found via Pelando" nor show the temperature.

## S6 on the owner's own products (2026-11-28)

7 links (2 Kabum PS5 consoles, 3 Amazon: PS5 bundle, Audio-Technica ATH-M50xBT2, Galaxy S26+, plus Magalu PS5 and
Samsung Galaxy S26+), one journey run, 327 s. Nothing reached `same` (no shared GTIN found), so nothing was accepted
by itself. Results of the review card (`probable` / `different`):

- **Right:** Amazon ↔ Kabum PS5 "Astro Bot + Gran Turismo 7" bundle found both ways (R$ 4.461 vs R$ 4.558), plus
  Carrefour R$ 4.599; Kabum ATH-M50xBT2 found from Amazon (R$ 2.199, flagged `price_outlier`); Amazon S26+ listings
  found from Samsung. Bundles with a single controller or other games were `different` as intended.
- **False probable (the matcher is too kind):** (1) Galaxy **S26** (no plus) offered as a match for the **S26+**, 3 Amazon
  listings and 1 Kabum, `title_similar`: the `+` is lost in the title comparison. (2) PS5 **Slim Disk** (disc edition,
  R$ 4.729) and the **GTA VI** bundle probable for a **Digital** console. (3) Audio-Technica **ATH-CKS50TW2** (earbuds)
  probable for the **ATH-M50xBT2**: the model codes differ but only one conflict (`s220`) was vetoed.
- **False different (safe side):** Kabum S26+ `SM-S947BZKR` (same model as the Samsung page, R$ 5.219) marked
  `title_different`.
- **Blocked as expected:** Magalu preview `Blocked` (rungs 1–2); Mercado Livre refused without a request; one Samsung
  search skipped as `not_results`.
- **Fixed the same day** (Phase 10, all 31 pairs added to `s6-candidates.json`, now 90): a `+` closing a model name is
  its Plus edition (`s26+` → `s26 plus`, so the edition veto applies; `50+12+10` MP is left alone); `digital` against
  `disco/disc/disk/fisica` is a `media_conflict`; a hyphenated family keeps up to three letters (`ath-m50` vs
  `ath-cks50`); a decimal screen (`6.3"` vs `6.7"`) is an `inch_conflict`; Samsung's long codes are model codes and the
  same family with another colour/region suffix (`sms947b…`) is `code_family` (probable, never ticked) instead of
  `mpn_conflict`; listing words (`celular`, `smartphone`, `tela`, `grande`, `pol`) no longer weigh in the title score,
  which brings Kabum's S26+ back. Left probable by choice: the GTA VI bundle and two other colours of the S26+ (the
  review card and the AI's "variant" answer them). Table: `[[0, 4, 59], [10, 17, 0]]`, no false same, no true product
  lost.
- **AI judge on the new gray zone** (21 probable pairs, `qwen2.5:7b`, temperature 0): 12 of 17 true pairs called the
  same, the other 5 "variant" (an invented colour, "Slim is not the original", "includes the DualSense"); of the 4 wrong
  ones, 2 different (G5 32", GTA VI) and 2 variant (other colour); **no false same**. With the person's verdicts (D30)
  shown as **earlier chat answers**, the model copied the last one: 5 of 17 right and one false same. Shown instead as a
  **reference list in the instructions** (3 accepted + 3 rejected pairs from other items): 13 of 17, no false same. The
  app uses the reference list.
- **Bigger model and a stricter prompt** (same 21 pairs, temperature 0, `BAIXOU_JUDGE_EXAMPLES` 0 / 3):

  | Model, prompt         | No examples | Person's verdicts (D30) | False same |
  | --------------------- | ----------- | ----------------------- | ---------- |
  | `qwen2.5:7b`, current | 12/17       | 13/17                   | 0          |
  | `qwen2.5:7b`, strict  | 7/17        | 5/17                    | 0          |
  | `qwen2.5:14b`, current | 12/17      | **16/17**               | 0          |
  | `qwen2.5:14b`, strict | 10/17       | 14/17                   | 0          |

  The strict prompt ("compare only attributes both titles state", reasons naming only written values) made both worse:
  longer instructions confuse small models. The 14B model with the person's verdicts missed only the PS5 bundle
  ("specifies each item separately"), ~1.6 s per pair after loading. Settings now suggests it.

## S8 — Flights: how to name a place, and how far ahead Google sells (2026-11-28)

Question: why did GRU → "Roma" in October 2027 find nothing, and what should the app send for a place? Method: 18 plain
requests to the same results page as S3, 12 s apart, round trips of 10 days (a few after a burst got the `sgsync`
"Verifying…" page, which the parser reads as `Blocked`; keep the gap).

| Query for the destination / origin                | Fares | Title                  |
| ------------------------------------------------- | ----- | ---------------------- |
| `Roma` from `São Paulo`, 4–14 Oct 2027            | 0     | de São Paulo a Roma    |
| `Rome` from `São Paulo`                           | 22    | de São Paulo a Roma    |
| `FCO` / `Rome` from `GRU`                         | 18    | de São Paulo a Roma    |
| `FCO airport` from `GRU airport`                  | 18    | de São Paulo a Roma    |
| `Calama` / `Calama, Chile` / `CJC airport`        | 12    | de São Paulo a Calama  |
| `El Loa Airport`                                  | 0     | the home page          |
| `CJC airport` from `CGH airport` (no such flights) | 0    | de São Paulo a Calama  |

- **The Roma bug is the name, not the date.** The pt-BR name resolves to a place with a page and no flights; the English
  name and the airport code do not. Dates in October 2027 (310 days ahead) were listed.
- **`XXX airport` is the form that works for both ends** (a bare code failed for CJC in S3, and the airport's name failed).
  So the app stores `São Paulo (GRU)` and sends `GRU airport`; older watches go as typed.
- **A page with no fares says nothing about why.** Unknown route, a date Google does not sell yet and a route with no flights
  all give the same 2 MB page with no message. Listed: departing 4 Oct 2027 (310 days). Not listed: 15 Nov 2027 (352), 15
  Dec 2027, Mar 2028. Between is unknown, so the app guesses 330 days and says "ainda não abriu" for an empty date beyond it.
- **End to end:** the engine test searched GRU → CJC, 4 Feb back 10 Feb 2027, ±1 day, after 18h: 3 dates read, the wanted
  one R$ 3.124 (LATAM, 1 stop, 19:30), 3 Feb R$ 2.880, 5 Feb R$ 3.318, verdict "normais".

