# Spike results

Findings from the spikes listed in [SOURCES.md](SOURCES.md#spikes-decide-feasibility-before-building). Throwaway code is fine;
the finding written here is what lasts. Each entry: date, what was tried, result, decision.

| #   | Question (short)                                     | Result                                                                                                                                                                    |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | JSON-LD price on the users' real stores              | 2026-11-27: 2 of 4 stores at rung 1 (Kabum, Samsung); Amazon needs rung 2 + its own extractor; ML blocks                                                                  |
| S2  | Rust impersonating client against blocking stores    | 2026-11-27: `wreq` (Chrome emulation) passes Amazon; ML still asks for login                                                                                              |
| S3  | Reading Google Flights for one real route            | pending                                                                                                                                                                   |
| S4  | Mercado Livre API: endpoints, auth, user setup       | partial: every endpoint tried needs an OAuth token; app setup not done yet                                                                                                |
| S5  | Tray + autostart on the author's desktop and Windows | partial: on Manjaro GNOME/Wayland the tray registers with AppIndicator and desktop notifications arrive (D-Bus captured, 2026-11-27); autostart and Windows not tried yet |
| S6  | Same product in other stores: search + matching      | started: VTEX EAN search works (Samsung, 2026-11-27)                                                                                                                      |

## Store table (S1/S2)

| Store               | Rung that works | Price found via                                                                               | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------- | --------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kabum               | 1               | JSON-LD `Product.offers.price` (4289, BRL, InStock)                                           | `price` is the cash/Pix price; `__NEXT_DATA__` also has `oldPrice` 4649.07 and `priceWithDiscount`. Page 24 KB, 0.2 s                                                                                                                                                                                                                                                                                                                                                                       |
| Samsung Shop (VTEX) | 1               | JSON-LD, two `Product` blocks                                                                 | One `Offer.price` 2699.00 and one `AggregateOffer.lowPrice` 2564.05: the extractor must pick one rule and keep it (proposal: lowest in-stock offer). The "captcha" match is only the reCAPTCHA asset, not a challenge                                                                                                                                                                                                                                                                       |
| Amazon.com.br       | 2               | No JSON-LD; buy-box JSON in `#twister-plus-buying-options-price-data` (`priceAmount` 4499.00) | Rung 1 gets a 3.9 KB "Continuar comprando" bot page with status **200** (detect by signature, not status). Rung 2 (`wreq` Chrome137) gets the full 1.7 MB page in 2 s. Needs a tiny per-store extractor. Tracking query params dropped; `/dp/<ASIN>` is enough                                                                                                                                                                                                                              |
| Mercado Livre       | none            | -                                                                                             | Rungs 1 and 2, and a real browser without login, all redirect (302) to `/gz/account-verification` ("acesse sua conta"). Both `/up/MLBU…` and `produto.mercadolivre.com.br/MLB-…` URLs. Options: official API with an OAuth app (S4), or rung 3 with the user's own logged-in webview session. Phase 3 live run: with redirects followed, one rung-2 request got the product page (title, image) but no price in JSON-LD; the next got the login wall again: inconsistent, still unsupported |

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
