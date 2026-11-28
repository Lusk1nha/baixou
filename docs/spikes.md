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

