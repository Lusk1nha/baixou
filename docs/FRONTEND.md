# Frontend

React + Vite + TypeScript (strict), inside the Tauri webview. The stack follows `ouvidinho`; the folder layout and the
quality bar follow `leadpulse` (feature-first, one place for colours, every state designed). Screens and routes are in
[SCREENS.md](SCREENS.md); colours are in [THEME.md](THEME.md).

## Design direction

The goal is an app that feels like a modern consumer product, not an admin panel. Easy first, pretty second, never at the
cost of the first.

- **One obvious action:** a big "paste a link" field at the top of the watchlist. Paste, Enter, a preview card appears
  (image, name, store, the price we just read), a suggested goal is pre-filled, one click to confirm. No wizard.
- **The list is the product.** Each row is a card: image, name, store chip, current price large, change since the last
  check (green down / red up), a sparkline, the goal or a "lowest in 30 days" badge. Drops are the loudest thing on screen.
- **Calm by default, loud on a drop.**
- **Fast feedback:** optimistic add, skeleton loaders, instant filter, `Ctrl K` palette (add, search, jump, theme).
- **Every state designed:** empty, loading, healthy, stale, blocked, price not found, out of stock, paused, offline.
  The health states and their wording are defined in [SOURCES.md](SOURCES.md#check-outcomes-and-item-health).
- **Charts that read at a glance:** a clean line, the goal as a dashed line, the lowest point marked, a 7d/30d/90d/all
  switch, hover values. Periods where the app did not see the price are drawn as gaps (dashed or grey), never interpolated.
- **Looks:** light and dark following the OS, one accent colour, generous spacing, rounded cards, tabular figures for
  prices, short purposeful motion that respects reduced motion.
- **Words:** short, human pt-BR ("Caiu R$ 120", "Menor preço dos últimos 30 dias"), never error codes.
- **Fake data is a design tool:** the fake gateway can force every state so each one can be polished.

### Quality bar (a requirement, not polish)

Every screen: hierarchy that makes the next action obvious; loading, empty and error states; light and dark; works from a
narrow window to a wide one; keyboard reachable with visible focus; text that helps. Every list has loading, empty and error.
A screen is not done until it was looked at in both themes with the fake gateway forcing each state.

## Stack

| Need            | Choice                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| Base            | React 19, Vite, TypeScript strict, **React Compiler** (no manual `useMemo`/`useCallback`/`memo` without a measurement) |
| Styling         | Tailwind 4, CSS-first (`@theme inline`), tokens in one file ([THEME.md](THEME.md))                                  |
| Components      | **shadcn CLI on Base UI** (`-b base`), generated into `src/components/ui`, used as generated                        |
| Server state    | TanStack Query                                                                                                      |
| IPC contract    | `invoke` + zod schemas in `shared/gateway/tauri/` (D17), checked against DTOs from a real run                       |
| UI state        | zustand (theme, filters, selection) and nothing that belongs to the backend                                         |
| Routing         | TanStack Router                                                                                                     |
| Charts          | Recharts through shadcn's `chart`; list sparklines are plain SVG                                                    |
| Palette         | shadcn `command` (Ctrl K)                                                                                           |
| Icons / toasts  | `lucide-react` / `sonner` (switch to Base UI's `Toast` if the CSP is ever tightened)                                |
| Motion          | `motion`, with `MotionConfig reducedMotion="user"`                                                                  |
| Font            | Inter Variable, tabular figures for prices                                                                          |
| Dates / money   | `Intl` (`pt-BR`), no library                                                                                        |
| Tests           | vitest + Testing Library                                                                                            |

Setup (Phase 1): `pnpm dlx shadcn@latest init -t vite -b base -p <preset> -y --no-monorepo`, then `shadcn add button input
badge card dialog dropdown-menu tooltip tabs switch select skeleton sonner command chart toggle-group`. Check that `command` and
`chart` have Base UI variants when adding; if not, adapt the Radix version or copy from `ouvidinho/packages/ui`.

UI language: pt-BR, texts only in `strings.ts`.

## Layout (feature-first)

```
src/
├── app/                  # composition only: providers/, router/ (routes.ts), shell/ (AppShell, sidebar, boundaries)
├── components/ui/        # shadcn output, used as generated
├── features/<name>/      # watchlist, item, alerts, settings (+ flights later)
│   ├── pages/            #   thin screens, one per route, lazy-loaded
│   ├── components/       #   components of this feature
│   ├── hooks/            #   orchestration: mutation + toast + navigation
│   ├── queries/          #   TanStack Query hooks; the only place that calls the gateway
│   ├── domain/           #   types and pure functions (price delta, status presenters); imports nothing
│   ├── strings.ts        #   this feature's texts
│   └── index.ts          #   public API of the feature
├── stores/               # zustand, UI-only
└── shared/               # gateway/ (interfaces + tauri + fake), states/ (loading, empty, error), components/, i18n/strings.ts, testing/
```

Direction is one way: **`app → features → shared`**. `shared` knows neither `app` nor `features`; a feature talks to another only
through its `index.ts`. `pages`, `components` and `hooks` never call the gateway or `bindings.ts`; only `queries/` and
`shared/gateway/` do. Colours only through tokens, texts only through `strings.ts`.

Technical names in English (`WatchRow`, `useAddItem`); product words in pt-BR only on screen.

## Gateway with a fake

`shared/gateway/` defines the interface; `tauriGateway` calls the shell's commands with `invoke` and validates every reply with zod (`tauri-gateway.test.ts` runs it
on DTOs captured from a real run); `fakeGateway` is in-memory with believable price histories and a switch to force any state. A provider chooses one, so the UI runs in a plain browser
(`pnpm dev:web`) and tests need no Rust.

As built in Phase 2:

- `shared/gateway/types.ts` is the contract (DTOs and the `Gateway` interface); the Tauri gateway returns these shapes.
- `shared/gateway/keys.ts` holds the TanStack Query keys, so a mutation in one feature refreshes what another shows. Each feature's
  `queries/` file owns its hooks (`useItems`, `useItem`, `useAlerts`, `useSettings`, …); hooks that orchestrate feedback (toasts)
  live in `hooks/` (`useItemActions`).
- The fake gateway (`shared/gateway/fake/`) is seeded with a fixed PRNG, so the demo is the same on every load. Scenarios:
  `demo`, `healthy`, `empty`, `offline`, `error`, `slow`, picked with `?scenario=` in the URL or in Settings → Dados de exemplo.
- Links containing `mercadolivre` fail the preview as blocked and links containing `sem-preco` as price not found, to show those states.
- The one generated component adapted by hand: `components/ui/sonner.tsx` reads our theme store instead of `next-themes`.

## Patterns

| Pattern               | Where                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------- |
| Boundary + suspense   | `QueryBoundary`: screens read with `useSuspenseQuery` and render the happy path        |
| Presenter per state   | `item-health-view.ts`, `alert-view.ts`: label, colour token and icon per state, no `if` chains in cards |
| Compound components   | `WatchRow.*`, `PriceChart.*`                                                           |
| Optimistic mutation   | add, pause, archive: snapshot, apply, roll back, reconcile                             |
| Event bridge          | one subscription at the root patches the Query cache from backend events               |

## Live updates

A single bridge subscribes to typed backend events (`PriceObserved`, `CheckFinished`, `AlertTriggered`) and patches the Query
cache. No polling. Resync on window focus.

## Native integration

- **Tray and close:** closing hides the window; quitting is explicit. A badge counts items that need attention.
- **Notifications:** OS notification when an alert fires, with an action that opens the product page in the default browser
  through a dedicated command (`open_page`, via `shared/gateway/open-page.ts`) that only accepts URLs already stored on
  an offer or just previewed.
- **Clipboard:** pasting a link into "add" is the primary flow.
- **Images:** the backend caches each product image locally; the UI shows the cached file, with a category icon as fallback.
