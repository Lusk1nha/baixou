# QA report — full pass (2026-11-28)

Branch `qa/full-pass`, from `origin/main` (2dbda16, the merge of phase 6; the local `main` was behind). Everything ran on
throwaway data (`BAIXOU_DATA_DIR` in a temporary folder); the owner's database was never touched. No token of any kind is
in this file.

## Executive summary

- **No false "same" in 161 candidates.** 5 judged `same` (all the same Samsung soundbar by model code, all right), 37
  `probable`, 119 `different`. The golden rule held.
- **Prices read match the page on 8 of 8 checked by hand** (Kabum ×3, Amazon ×2, Samsung ×2 plus the Kabum NV3 PIX
  price). The other 11 added items were not compared with the page (see "Not verified").
- **Worst backend finding:** a store _category_ link is accepted as a product (`kabum.com.br/gamer/nintendo` became
  "Console Nintendo Switch OLED…" at R$ 2.699 and would be watched under the category URL). Left for the backend (B1).
- **Frontend:** 9 problems fixed, each with a before/after test where a test can see it. The biggest: text contrast below
  AA in both themes (price and status colours, muted text, inactive tabs, a lime step badge invisible on white), stores
  and diagnostics panels blank on error, "Close" in English on every dialog, charts with no accessible name.
- **Not possible here:** the Telegram end-to-end (needs the real Tauri window and the owner's token; no
  desktop-control tool in this session). The real window was not opened either.
- Gates: `pnpm check` equals `lint + typecheck + test` green; its `format:check` fails only on the owner's uncommitted
  `.claude/launch.json` (same before and after). Frontend tests 39 → 88; Rust 95 passed, 5 ignored (unchanged, no Rust
  tests added by rule).

## Bugs fixed (frontend)

| Commit    | Before                                                                                                                                                                              | After                                                                              | Test                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `324d568` | Settings → Lojas rendered nothing when the list failed or was empty; Diagnóstico showed a skeleton forever on error                                                                 | Error state with retry; empty sentence                                             | `app/settings-states.test.tsx` (failed on the old code)               |
| `7f06a90` | pt-BR texts outside `strings.ts`: palette dialog (local `const s`), `aria-label="Filtrar lista"`, "Ações para …"                                                                    | All in `strings.ts`                                                                | grep; lint                                                            |
| `fe0578e` | The price chart and flight chart's SVG was `role="application"` with no name; the period switch was named like the chart                                                           | `role="img"` + summary label ("de R$ x a R$ y"); the switch is "Período do gráfico" | checked in the browser (no unit test: attribute only)                 |
| `ebb4565` | Escape did not close the inline manual price form; focus was lost                                                                                                                   | Escape closes; focus returns to the pencil                                         | `app/ui-regressions.test.tsx` (failed on the old code)                |
| `0576746` | A long unbroken product name overflowed and was cut by the item card at 375 px                                                                                                      | `wrap-anywhere` on the item title and inspector                                    | measured in the browser (`scrollWidth == clientWidth`); jsdom has no layout |
| `04fb3e7` | Every dialog and sheet close button was announced "Close" (English)                                                                                                                 | "Fechar"                                                                           | `app/ui-regressions.test.tsx` (failed on the old code)                |
| `d399ae1` | Contrast below AA: price down/up, status ok/bad (3.7–4.4:1 light; 3.3–3.8:1 dark), muted text on the page background (4.4:1), inactive tabs (4.05:1), Ollama guide step badge lime-on-white (1.3:1), `opacity-80/90` on text | All text pairs ≥ 4.5:1 in light and dark; badge uses the filled primary            | `styles/theme-contrast.test.ts` reads `theme.css` (7 pairs failed before) |
| `134d741` | The chart reveal (clip-path) ignored `prefers-reduced-motion`                                                                                                                       | No reveal under reduced motion                                                     | not unit-tested (needs a real media query)                            |
| `6eb7dad` | "Galaxy Buds3 Pro" got the phone icon (the `galaxy` rule came before `buds`)                                                                                                       | Headphones rules first                                                             | `domain/category.test.ts` (failed on the old code)                    |
| `e1f91b6` | A relative time of 23.8 h read "há 24 horas", 59.6 min read "há 60 minutos"                                                                                                         | Truncates instead of rounding up                                                   | `shared/format/format.test.ts` (failed on the old code)               |

The contrast before/after was measured in the browser with a script that composites text colour over the real
background in each theme (transitions off). After the change the only items left are decorative (aria-hidden store
initials) or measurement artefacts on gradients.

## Bugs NOT fixed (backend and others)

| #   | Severity       | What                                                                                                                                                                                                                                                                    | Repro                                                                                                                                                                                                                                        |
| --- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | **alto**       | A category/listing link is accepted as a product. The first product of the page is read and the item is stored with the category URL, so alerts would be about a random product.                                                                                       | `BAIXOU_JOURNEY_URLS=https://www.kabum.com.br/gamer/nintendo cargo test -p baixou --test journey -- --ignored --nocapture` → `PREVIEW Kabum · R$ 2699,00 · Console Nintendo Switch OLED + Super Mario Bros. Wonder…`, item added. Expected: `PriceNotFound` or "this is not a product page". |
| B2  | alto (AI)      | The local judge (`qwen2.5:7b`) said **same** for Mondial `AFD-40` _com divisória_ 220 V (Carrefour) against the Amazon `AFN-40-BI` 110 V item; on the review card that is pre-ticked. Its reasons are sometimes invented (colours that are in neither title). There is no deterministic voltage (110/220 V) veto in `matching.rs`. | Replay of the 37 saved `probable` candidates through `LlmJudge::ask` (no store requests): 21 `Same`, of which this one is wrong and `SNV3SM3/1T0` (another SKU code) is doubtful; `Odyssey G5` was called `Variant` because of "curvatura", which is the same product. |
| B3  | médio          | `ACCESSORY` contains `para`, so a real match is vetoed: Amazon "SSD Kingston NV3 1TB … **para** Upgrade de PC – SNV3S/1000G" (same model code) became `different (accessory)`. Costs the best cross-store match of that item (R$ 1.072 vs R$ 1.000).                       | Seed Kabum `621162`; candidate `https://www.amazon.com.br/dp/B0DBR3DZWG`. `crates/watch/src/domain/matching.rs:192`.                                                                                                                          |
| B4  | médio          | Capacity/model-number conflicts are not vetoed: "Kingston NV3 **2TB** … SNV3S/**2000G**" is `probable` for the 1TB item; "Galaxy **S26**" is `probable` for "Galaxy **S25**" (the judge got both right). Not a false same, but noise on the card.                       | Same run: `candidates` rows with `title_similar` (+ `price_outlier`) for those titles.                                                                                                                                                        |
| B5  | médio          | Flights: `passengers = 2` is stored but the price is for 1 adult (known gap in PLAN). The card says nothing, so a user who picked 2 reads a 1-adult price. (Compared with Google's own explore card: Lisboa R$ 3.872 for 1 adult vs R$ 3.894 in the app for the 2-adult watch.) | Watch GRU→Lisboa, `passengers=2`, `trip_days=14`, check.                                                                                                                                                                                      |
| B6  | baixo          | Kindle edition page shows R$ 34,91 (visible, buy box) but the read is `PriceNotFound`.                                                                                                                                                                                  | `https://www.amazon.com.br/dp/B07V8LHWZ5`.                                                                                                                                                                                                    |
| B7  | baixo          | A Samsung product that redirects to the generic offers page (`/br/galaxy-s25-512gb/p` → `samsung.com/br/offer/deals/`) is `PriceNotFound`, not "link inválido".                                                                                                        | `https://shop.samsung.com/br/galaxy-s25-512gb/p`.                                                                                                                                                                                             |
| B8  | baixo          | A flight route Google does not know (`Xyzzyville → Qwertyland`) ends as health `price_not_found` ("Preço não encontrado"), which hides that the route may be wrong.                                                                                                     | `add_flight` + `check_flight` with those names.                                                                                                                                                                                               |
| B9  | baixo          | A generic search for a product title that is a category page made Samsung's search report `not_results` and be skipped ("search blocked"), a miss not a block.                                                                                                          | Same run as B1, log line `search blocked; store skipped this run host="shop.samsung.com" signal=not_results`.                                                                                                                                  |
| B10 | info           | One Amazon search met the bot interstitial (`signal=challenge`) and the engine skipped Amazon for that run, correctly, with no retry. Later items searched Amazon again (new run each); see the request count.                                                          | Log of the run on 28 Nov, item "Console Sony PlayStation 5…".                                                                                                                                                                                 |

Also seen, harmless: with the browser's `?scenario=offline` the "Sem conexão" banner and a "loja bloqueando" banner show
together; the second one is stale state, not a new failure.

## Backend follow-up (same branch, after the first delivery)

Fixed, each with a Rust test that failed before: **B1** (a `CollectionPage`/`SearchResultsPage` is never a product;
fixture `kabum-category.html`), **B3** (`para` out of the accessory list; a shared model code such as `SNV3S` keeps a
buried match as `probable`), **B4** (capacity, model number and hyphenated model family conflicts), **B2** in its
deterministic part (voltage veto, `AFN-40` ≠ `AFD-40`, so the AFD fryers are `different` before the AI sees them; the AI
itself and its invented reasons are unchanged), **B7** (a product page sent to an unrelated page with no price is
`Gone`). Replaying the 161 saved candidates changed exactly the expected ones: NV3 2TB, S26, the two AFD fryers went to
`different`; the buried Amazon NV3 1TB and three Buds3 pages went to `probable`. The S6 table (59 labelled results) is
unchanged. Rust: 95 → 98 passed, clippy and fmt clean.

Then **B5** and **B6**. B5: Google's query takes no passengers (`for 2 adults`, `with 2 adults` and `px=2` each gave the
1-adult page or the home page), so the page is read for 1 adult and `for_passengers` multiplies fares and the "cheaper
than usual" amount by the adults (a party's seat buckets are not seen). B6: a Kindle page has no add-to-cart form; its
price is in the `apex-pricetopay-accessibility-label` ("R$ 34,91 com 18 por cento de desconto"), now a fallback; read
as R$ 34,91 on the real page (one Amazon request, rung 2), fixture `amazon-kindle.html`.

Still open: **B8** (route wording), **B9**, **B10**, and the AI judge's own errors.

## Part 1 — real engine, real stores

27 links + 1 earlier run (28 attempts), 19 items added, 8 categories: SSD, monitor, mouse, console, small cable,
phone/earbuds/soundbar, air fryer (voltage), book (paper and Kindle), plus traps. Rung 1 for Kabum and Samsung; Amazon
and Magazine Luiza at rung 2 (as in the spikes).

| Product (store)                                        | Result                | App price | Page price (checked by hand) | same / prob. / diff. | Verdict right? / note                                                                                          |
| ------------------------------------------------------ | --------------------- | --------- | ---------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------- |
| SSD Kingston NV3 1TB (Kabum)                           | Read                  | 999,99    | 999,99 (PIX; 1.352,93 struck) | 0 / 5 / 8            | **Missed match** B3 (Amazon same model vetoed); Carrefour exact code stayed probable (price 1.915 outlier); 2TB probable B4 |
| Monitor AOC Agon G50 (Kabum)                           | Read                  | 599,00    | 599,00                       | 0 / 1 / 9            | Amazon probable is the same product, conservative                                                              |
| Monitor LG UltraGear 27G411B (Kabum)                   | Read                  | 999,99    | -                            | 0 / 1 / 6            | Amazon probable = same product                                                                                 |
| Monitor Samsung Odyssey G5 32" (Kabum)                 | Read                  | 1.210,49  | -                            | 0 / 2 / 10           | Both probable are the same model (Amazon, Samsung)                                                             |
| Monitor HQ Battle 27" (Kabum, long name)               | OutOfStock            | -         | not opened                   | -                    | Expected value, not an error                                                                                   |
| SSD Kingston NV2 1TB (Kabum)                           | OutOfStock            | -         | not opened                   | -                    | Same                                                                                                           |
| SSD WD Black SN770 (Kabum)                             | OutOfStock            | -         | not opened                   | -                    | Same                                                                                                           |
| Cabo HDMI 5 m (Kabum, marketplace seller)              | Read                  | 66,49     | 66,49                        | 0 / 3 / 5            | Probables are other brands: right to not tick them                                                             |
| PS5 Slim Digital (Kabum 989702)                        | Read                  | 4.299,00  | -                            | - (search hit the Amazon challenge) | -                                                                                                |
| Galaxy Buds3 FE (Kabum)                                | Read                  | 559,55    | -                            | 0 / 5 / 11           | Amazon black (539) and gray (560) both probable: colours differ by design                                     |
| Nintendo category link (Kabum `/gamer/nintendo`)       | **Read (wrong)**      | 2.699,00  | n/a: not a product           | 0 / 0 / 7            | **B1**                                                                                                         |
| Mouse Logitech G305 (Amazon, 6 tracking params)        | Read                  | 169,99    | 169,99                       | 0 / 1 / 5            | URL cleaned to `/dp/B08GR6J2V6?th=1`; Kabum probable is the same mouse                                        |
| Mouse Logitech G502 X Plus (Amazon)                    | Read                  | 699,97    | -                            | 0 / 0 / 6            | -                                                                                                              |
| Mouse Logitech G PRO X Superlight 2 (Amazon)           | Read                  | 735,09    | -                            | 0 / 0 / 6            | Kabum "Superlight 2 **DEX**" is a different product: right                                                    |
| Mouse Logitech G403 (Amazon)                           | Read                  | 186,82    | -                            | 0 / 1 / 1            | -                                                                                                              |
| Book Hábitos Atômicos, paper (Amazon)                  | Read                  | 36,75     | 36,75 (capa comum)           | 0 / 1 / 0            | Carrefour probable = same book, price outlier (63)                                                             |
| Kindle edition (Amazon)                                | **PriceNotFound**     | -         | 34,91                        | -                    | B6                                                                                                             |
| Air fryer Mondial AFN-40-BI (Amazon, 110/220 V)        | Read                  | 259,90    | -                            | 0 / 2 / 5            | Carrefour `AFD-40` 110 V and 220 V probable: different model (divisória) and voltage: right as probable; judge B2 |
| Air fryer Mondial AF-31 (Amazon)                       | PriceNotFound         | -         | no buy box (see all options) | -                    | Plausible: no current offer                                                                                    |
| PS5 Slim Digital pack (Amazon, link with `dib`/`qid`)  | Read                  | 4.299,00  | -                            | 0 / 2 / 1            | Kabum 4.558 "+DualSense" probable; judge said Variant                                                          |
| Galaxy S25 256 GB (Samsung)                            | Read                  | 3.499,20  | 3.499,20                     | 0 / 4 / 12           | Three Amazon probables are the same phone; S26 probable is not (B4)                                            |
| Galaxy S25 512 GB (Samsung)                            | PriceNotFound         | -         | page redirects to deals      | -                    | B7                                                                                                             |
| Galaxy S25 Ultra 256 GB (Samsung)                      | Read                  | 4.798,80  | -                            | 0 / 5 / 11           | Probables are the same phone at 4.664–6.240                                                                    |
| Galaxy Buds3 Pro (Samsung)                             | Read                  | 2.199,00  | 2.199,00                     | 0 / 4 / 13           | Probables are the same earbuds                                                                                 |
| Soundbar HW-Q600H (Samsung)                            | Read                  | 2.564,05  | -                            | **5** / 0 / 3        | **5 of 5 truly the same** (model code equal), 3 accepted by the journey (Amazon, Kabum, Carrefour)             |
| Mercado Livre link                                     | Blocked, no request   | -         | -                            | -                    | Refused with manners (no request made)                                                                         |
| Magazine Luiza home                                    | Blocked               | -         | -                            | -                    | Falls to the manual offer flow in the UI                                                                       |
| Kabum 404 / Amazon `/dp/B000000000` / `amzn.to` fake   | Gone                  | -         | -                            | -                    | Right                                                                                                          |
| Kabum home / `not a link`                              | PriceNotFound / `link.invalid` | - | -                         | -                    | Right                                                                                                          |
| Same link twice                                        | `offer.duplicate`     | -         | -                            | -                    | Right                                                                                                          |

Other checks of Part 1:

- **Alerts, outbox, sanity (fake store, real engine + SQLite).** Console 4.999 → 4.799 → 4.799 → 4.299, goal 4.500: three
  alerts (`new_low` ×2, `below_target` once). Desktop delivered 3; Telegram, simulated offline, delivered 0, then on return
  3, with no duplicate on the third round and none in quiet hours. A 3.500 → 350 jump: the first 350 read left the price at
  3.500 (Suspicious); the second matching read accepted it and only then did the alerts fire. Duplicate offer refused.
- **Flights (3 real routes through Google Flights):** domestic GRU→SSA (2 dates; Gol R$ 1.137, verdict `normal`), international
  GRU→LIS return 14 days (LATAM R$ 3.894, verdict `low`), near date GRU→SDU for tomorrow (LATAM R$ 3.052, `high`). Refused:
  past date, origin = destination, window of 9 days, end before start, zero passengers (all `input.invalid`). The
  one-to-one comparison with the Google page was not possible (its URL parameters were not parsed); only the explore card
  was compared (B5).
- **AI.** Ollama was local with `qwen2.5:7b`. The judge was replayed over the 37 saved `probable` candidates (no store
  traffic): see B2. It labelled colour differences that were not in the titles, so its "variant" is not reliable. The
  Settings error state with an invalid endpoint was checked only on the fake gateway.
- **Not run live:** breaker after 3 blocks, backoff after failures, offline-is-not-failure, manual offer going stale after
  2 weeks (all covered by Rust tests, none provoked on a real store because that would mean hitting a store on purpose).

### Requests per store (estimate, upper bound of what the engine sent)

Counted from the logs and the number of searches (one title query per store per added item, no retry observed):

| Store          | Reads | Searches | Accepts | Browser (by hand) | Total ≈ |
| -------------- | ----- | -------- | ------- | ----------------- | ------- |
| Kabum          | 14    | 11       | 1       | 4                 | **30**  |
| Amazon BR      | 10    | 12       | 1       | 5                 | **28**  |
| Samsung        | 5     | 15       | 0       | 3                 | **23**  |
| Terabyte (generic search) | 0 | 19  | 0       | 0                 | 19      |
| Carrefour (generic search) | 0 | 19 | 1       | 0                 | 20      |
| Google Flights | 12 (≈1 per date, plus the earlier run) | - | -  | 1 (landing page) | ≈ 13    |

All below the ~40 per store budget. Gaps and Polite jitter were never lowered. One thing to own: after the Amazon
challenge the run kept going (the engine only skipped Amazon for that item), so Amazon was asked for once more per later
item; I should have stopped that store by hand for the rest of the session, as the brief says.

## Part 2 — screens (browser, fake gateway)

Method: `pnpm dev:web` already running on :1420, the built-in browser, scripts reading the DOM (overflow, names, English
words, contrast), keyboard checks with real key presses, `?scenario=`.

### Coverage matrix

| Screen / state                         | Light | Dark | 375 | 590 (≈ 200% zoom of 1180) | 768 | 1180 | 1600 | Result                                                                  |
| -------------------------------------- | ----- | ---- | --- | ------------------------- | --- | ---- | ---- | ----------------------------------------------------------------------- |
| `/` list, demo                         | ok    | ok   | ok  | ok (dark)                 | ok  | ok   | not audited | No horizontal scroll, nothing outside the viewport; summary tiles scroll sideways on purpose |
| `/item/:id` (7 items, demo)            | ok    | ok   | ok  | ok (dark)                 | ok  | ok   | not audited | Bottom nav does not cover the last card; giant name fixed               |
| `/alerts`                              | ok    | ok   | ok  | ok (dark)                 | ok  | ok   | not audited | -                                                                       |
| `/settings` (all sections)             | ok    | ok   | ok  | ok (dark)                 | ok  | ok   | not audited | Stores/Diagnostics error blank: fixed                                   |
| `/flights`, add dialog                 | ok    | ok   | ok  | ok (dark)                 | ok  | ok   | not audited | Past days disabled, route fields labelled                              |
| `/flight/:id`                          | -     | -    | -   | -                         | -   | -    | -    | Only the not-found state was checked (`/flight/x`)                       |
| States `empty`, `error`, `offline`     | -     | ok   | -   | -                         | -   | ok   | -    | Texts read for every route; error shows "Tentar de novo" everywhere     |
| States `slow`, `healthy`               | -     | -    | -   | -                         | -   | -    | -    | Not run                                                                 |
| Item not found, flight not found       | -     | ok   | -   | -                         | -   | ok   | -    | Designed empty state with a way back                                    |
| Huge data: 300-char unbroken name      | -     | ok   | ok  | -                         | -   | ok   | -    | Fixed at 375. R$ 0,01 / 999.999,99 covered by a format test, not on screen. 100+ items: not tried |
| Dialogs: add, mark bought, palette     | -     | ok   | -   | -                         | -   | ok   | -    | Focus goes in, Esc closes, focus returns to the trigger; Ctrl K works  |
| Manual price form                      | -     | ok   | -   | -                         | -   | ok   | -    | A value over 40% away asks twice ("Confirmar mesmo assim"); fixed Esc   |

Checked and fine: Tab order is the visual order and every stop shows a ring; the first stop is the logo (no "skip to
content"); `lang="pt-BR"`; no English in `aria-label`, `title`, `alt`, `placeholder` or `sr-only` text after the fix; no
inline colours (only tokens), no `dangerouslySetInnerHTML` outside shadcn's `chart.tsx` (CSS variables, as generated), no manual memoisation outside
shadcn's generated `chart.tsx`/`field.tsx`; token field is `type=password`, `autocomplete=off`, and a wrong token shows
a plain-words error that does not echo it; `CountUp` and the theme switch honour reduced motion.

Console: no errors. `The width(0) and height(0) of chart…` warnings from Recharts appeared only while my scripted route
changes mounted and unmounted the chart faster than it could measure; a fresh load of an item (375 and 1180) logged none.

**Not verified:** screen-reader output (no screen reader), listener leaks when navigating (no devtools heap), network
loops (the fake gateway makes no requests; the real one is IPC), CSP violations inside the real webview.

### Screenshots

Taken and looked at in the browser pane (list light and dark at 1180, item at 375 dark, Kabum/Amazon/Samsung pages used as
evidence). They were not saved to the repository; re-take with `pnpm dev:web` and the viewport tool.

## Part 2.7 — Telegram: not tested

Needs the real Tauri window (`pnpm dev` does not talk to Telegram from the browser) and the owner's bot token. No
desktop-control tool was available, so the window was never opened and the token was never requested. What was checked
without it: the setup form on the fake gateway (step 1, invalid-token message), the outbox with a simulated second channel
(delivery on return without duplicates or loss; see Part 1). Still to do by hand: (a)–(h) of the brief, including the grep
of `<data dir>/logs` for the token and the `sqlite3` check after "Desconectar".

## Part 3 — automated tests

Before: frontend 39 tests in 9 files; Rust 95 passed, 5 ignored. After: frontend **88 tests in 15 files**; Rust unchanged.

Covered before: money parsing, health summary rules (`isOnGoal`, `trendOf`), flight helpers and chart, alerts grouping,
watchlist filters, the Tauri gateway contract (zod).

Added: settings error/empty states and the manual-price Escape and Fechar button through the whole `App` on the fake
gateway (`app/*.test.tsx`; a small jsdom shim for `matchMedia` and `ResizeObserver` lives in the test), contrast of every
text token pair in both themes, category guess, health tone and attention, `droppedThisWeek`, `isLowestEver`,
`distanceToGoal`, `checkTone`, every formatter (money edges R$ 0,01 and R$ 999.999,99, percent, calendar dates with no
time zone, bytes, relative time), and `healthView` (no technical term in labels).

Gaps (frontend): `domain/flight.ts` helpers beyond the chart, watchlist sorting and the add-bar state machine (UI only),
the Tauri gateway error mapping beyond the contract, every `ui/` component other than the three above.

Gaps (Rust, noted, no tests added): a category/listing page must not be a product (B1); `para` must not veto a candidate
that has the same model code (B3); capacity and model-number conflicts (B4); voltage veto; Kindle price (B6); a redirected
Samsung page (B7); passengers in the Google query (B5); and an integration test of the breaker opening on three blocks
against `pnpm fake-store` (the fake serves 403 on `/bloqueado`, but an item cannot be added there, so it needs a
scripted "turns into 403 on the Nth request" page).

## Ideas (not implemented), by value / effort

1. **Detect non-product pages** (JSON-LD `ItemList`, no `Product`) and say "isto parece uma categoria". High value, low effort (B1).
2. **Deterministic vetoes for voltage (110/220 V), capacity (1TB vs 2TB) and model number (S25 vs S26)**, and drop `para` from the accessory list. High value, low effort.
3. **Never pre-tick on the AI's word alone when a deterministic conflict exists**; show the model's reason only if it quotes the titles. High value, medium effort.
4. **Per-route `document.title`** ("Alertas · Baixou", item name). Medium value, trivial effort.
5. **"Pular para o conteúdo"** link as the first Tab stop. Medium value, trivial effort.
6. **Show "preço para 1 adulto"** on a flight card when passengers > 1, until the price is multiplied or fetched per passenger (B5). Medium value, low effort.
7. **Offline and store banners together:** hide "bloqueando" while offline, since the state is old. Low value, low effort.
8. **Name the route problem** when Google has no results for an airport name ("não achamos essa rota; confira o nome"). Medium value, low effort.
9. **Visual regression run** (Playwright screenshots of every route × theme × width) in CI. High value, medium effort, but it adds a dependency, which this pass was told not to add.
10. **A "stop this store" switch in the journey test** (stop after the first challenge) so an automated pass can respect the rule without a human. Low value, low effort.
11. `components/ui` edits now exist (`dialog.tsx`, `sheet.tsx` for "Fechar", `tabs.tsx` for muted text). Worth a note in `docs/FRONTEND.md` that these files carry local pt-BR/contrast edits, so a future `shadcn add` does not undo them.

## What was not possible to test, and why

- Telegram end to end and the real Tauri window (tray, close to tray, notification click, CSP in the webview): no desktop control, no token.
- A real suspend/resume, the breaker and backoff on a live store: would mean provoking blocks on purpose.
- Price compared with the page for 11 of the 19 added items and all flights: request budget and time; the 8 compared all matched.
- 1600 px, `slow` and `healthy` scenarios, 100+ items, `/flight/:id` with data, Windows.
- Screen readers, listener leaks, request loops.
