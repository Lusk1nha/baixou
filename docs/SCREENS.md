# Screens

The visual reference is the set of interactive mockups made during design (watchlist and item health states). They were
throwaway sketches; this file is what counts. When a screen is built, the PR shows a capture of it in light and dark.
No login, so no route guards. The app opens on a welcome screen (`features/welcome`: logo, then after 1 s the "Entrar" button;
not authentication, see D6) and, only on the first run, a 6-step tour (name, theme and colour, start with the computer, what it is, how it works, how it behaves). It wraps the router from inside the providers (`App`'s `gate`); the "seen" flag and the optional name (greeting on later launches) are in `localStorage` (`baixou-intro`).

## Routes

| Route           | Screen          | What it shows                                                                                                   | Phase | State |
| --------------- | --------------- | --------------------------------------------------------------------------------------------------------------- | ----- | ----- |
| `/`             | Watchlist       | Paste field, summary (watching, dropped this week, possible savings), filters, rows, attention banner           | 2     | ✅    |
| (inline on `/`) | Add item        | Preview card (image, name, store, price just read), suggested goal, confirm; or why the price could not be read | 2     | ✅    |
| `/item/:id`     | Item            | Big price, chart with goal line and lowest point, goals panel, last 30 checks strip, recent failures, actions   | 2     | ✅    |
| `/alerts`       | Alerts          | Feed: drops, goals reached, back in stock, items that need attention                                            | 2     | ✅    |
| `/settings`     | Settings        | General (theme, tray, autostart, intervals), Notifications (desktop, Telegram + test), Comparar com IA, Stores, Export | 2     | ✅    |
| `/settings/diagnostics` | Diagnostics | Connection, last and next round, alerts waiting, database size; opened from Settings → Sistema | 2 | ✅ |
| `Ctrl K`        | Command palette | Add link, search items, jump to an item or screen, toggle theme                                                 | 2     | ✅    |
| `/flights`      | Flights         | A card per route: the price of the person's own dates with a deal badge (Google's verdict and the Baixou's own history), the nearby days as a strip, history; add dialog (airports picked from a list, departure and return dates, slack 0–3 days, leave after, adults) | 7     | ⚠️    |
| `/flight/:id`   | Flight          | The price of the wanted dates and whether it is a deal, price over checks ("Ver por data": a line per departure date), the last check per date, the route's alerts | 7     | ✅    |

Empty state of `/`: the paste field centred with an example link and one sentence on what happens next.

## Watchlist

- Row: image, name, store chip (of the best offer; "em 3 lojas" from Phase 6), large price, change since last check, sparkline, goal or "lowest in 30 days" badge.
- Filters: All, Dropping, On goal, **Needs attention** (blocked, stale, price not found).
- A store-level banner replaces repeated per-item noise: "Mercado Livre is blocking checks (2 of 2 items)" with
  **Try with browser** (moves that host one rung up the fetch ladder) and **Pause store 24 h**.
- A global banner when the machine is offline ("No connection, checks resume on their own"); nothing is marked broken then.

## Add item

1. Paste a link, Enter. A skeleton card appears and the first check runs **before** saving.
2. Success: "Read R$ 3.379 on this page", name and image filled in. Failure: the reason in plain words and "Open the page".
3. A goal is pre-filled (10% below today) with quick chips (-5%, -10%, -15%, custom value). Confirm adds the item.

## Item

- Header: image, name, store, link to the page, **Check now**, **Pause**, **Archive**, **Mark as bought**.
- Offers (Phase 6): one row per store with its price, health and link, the best one marked; **Adicionar outra loja**
  (paste a link; read before it is added, error inline) ✅, **Procurar em outras lojas** ✅ (also runs after an item is added and weekly) with the review card: proven matches
  pre-ticked, probable ones unticked with the reason in plain words, discarded ones behind "Ver descartados", the seller
  when it is a marketplace; "Acompanhar N lojas" reads each page and adds it. Removing a
  store keeps its history; the only store cannot be removed (archive the item). The chart shows the best price, and
  "Ver por loja" adds one dashed line per store. Review card for found candidates: pre-ticked when the same product is
  certain or when the optional AI judge says it is the same product (its one-line reason under the title), the reason in
  plain words for each ("mesmo código de barras", "1TB em vez de 825GB"), discarded ones folded away,
  "frete não incluso" next to compared prices.
- Chart: goal as a dashed line, lowest point marked, 7d/30d/90d/all, gaps where the price was not seen.
- Goals panel: one or more rules (see ARCHITECTURE.md, `AlertRule`), each with a toggle.
- Health: strip of the last 30 checks (read / failed / machine off), last seen time and price, recent failures with the
  reason and the action that fits (try again, open the page, paste another link, pause).
- **Mark as bought:** record the price paid; the item leaves the list and feeds "you saved R$ X so far".

## States every screen must handle

Loading (skeleton), empty, error with a next step, healthy, stale (price greyed with "last seen 2 days ago"), blocked,
price not found, link no longer valid, out of stock, paused, offline.
