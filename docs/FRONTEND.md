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
  prices, short purposeful motion that respects reduced motion. Motion budget: a screen's entrance settles in about half
  a second (each visit plays it), animate `transform`/`opacity`, never a size, and nothing loops forever on a screen that
  stays open (attention cues repeat a few times; `motion-budget.test.ts`): an endless animation keeps WebKit painting.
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
| IPC contract    | `invoke` + zod schemas in `infrastructure/tauri/` (D17), checked against DTOs from a real run                       |
| UI state        | zustand (theme, filters, selection) and nothing that belongs to the backend                                         |
| Routing         | TanStack Router                                                                                                     |
| Charts          | Recharts through shadcn's `chart`; list sparklines are plain SVG                                                    |
| Palette         | shadcn `command` (Ctrl K)                                                                                           |
| Icons / toasts  | `lucide-react` / `sonner` (switch to Base UI's `Toast` if the CSP is ever tightened)                                |
| Motion          | `motion`, with `MotionConfig reducedMotion="user"`                                                                  |
| Font            | Geist Variable (tabular figures), Nunito Variable for headings                                                                         |
| Dates / money   | `Intl` (`pt-BR`), no library                                                                                        |
| Tests           | vitest + Testing Library                                                                                            |

Setup (Phase 1): `pnpm dlx shadcn@latest init -t vite -b base -p <preset> -y --no-monorepo`, then `shadcn add button input
badge card dialog dropdown-menu tooltip tabs switch select skeleton sonner command chart toggle-group`. Check that `command` and
`chart` have Base UI variants when adding; if not, adapt the Radix version or copy from `ouvidinho/packages/ui`. Phase 7
added `calendar` (react-day-picker, with its `ptBR` locale: native date inputs follow the OS locale), `field` and `button-group`.

UI language: pt-BR, texts only in `strings.ts`.

## Layout (domain-driven, layered)

The frontend mirrors the Rust core: a pure **domain**, a **port** (`Gateway`) with **adapters**, **application** hooks as
use cases, and **UI** on top. The layers are enforced by ESLint (`no-restricted-imports` per folder in `eslint.config.js`).

```
src/
├── app/                      # composition root: App, providers/ (GatewayProvider injects the adapter), router, shell/
├── domain/                   # shared kernel, pure TypeScript (no React, no I/O): the product's model and rules
│   ├── item.ts  money.ts  health.ts  rules.ts  alert.ts  store.ts  settings.ts  link.ts  category.ts
│   ├── gateway.ts            #   the port: what the UI needs from the backend (+ DemoControls on the fake one)
│   └── index.ts              #   import everything from '@/domain'
├── infrastructure/           # adapters of the port; only app/ imports them
│   ├── create-gateway.ts     #   factory: Tauri in the desktop window, fake in a browser
│   ├── tauri/                #   schemas.ts (wire format, zod) · mappers.ts (wire → domain) · tauri-gateway.ts (invoke)
│   └── fake/                 #   in-memory backend, seeded PRNG, demo scenarios
├── features/<context>/       # watchlist, item, alerts, settings, flights: one bounded context each
│   ├── domain/               #   this context's pure rules (filters, chart points, grouping); imports only @/domain
│   ├── application/          #   use cases as hooks: TanStack queries, mutations, orchestration (toast, navigation)
│   ├── ui/pages/             #   thin screens, one per route
│   ├── ui/components/        #   components of this context
│   ├── strings.ts            #   this context's texts
│   └── index.ts              #   public API of the context
├── shared/
│   ├── application/          #   useGateway, useOpenPage, query keys
│   ├── ui/                   #   presenters (health-view), shared components, states/ (empty, error)
│   ├── state/                #   zustand, UI-only (theme, palette)
│   ├── format/  i18n/        #   Intl formatting, shared texts and error messages
└── components/ui/            # shadcn output, used as generated
```

| Layer                     | May import                                                     |
| ------------------------- | -------------------------------------------------------------- |
| `domain`, `features/*/domain` | `@/domain` only                                            |
| `infrastructure`          | `@/domain`, zod, Tauri API                                     |
| `shared`                  | `@/domain`, other `shared`, `components/ui`                    |
| `features/*/application`  | the above + its own `domain`; the only feature code that calls the gateway |
| `features/*/ui`           | the above + its own `application`; other contexts only through their `index.ts` |
| `app`                     | everything (it composes)                                       |

Colours only through tokens, texts only through `strings.ts`. Technical names in English (`WatchRow`, `useAddItem`);
product words in pt-BR only on screen. A new screen is a new context (or a page in one); a new backend is a new adapter of
`Gateway`; a new rule about items goes in `domain/`, with a test next to it.

## Gateway: port and adapters

`domain/gateway.ts` is the port. `infrastructure/tauri` implements it over the shell's commands: `schemas.ts` validates
every reply (the boundary is untrusted until parsed), `mappers.ts` turns the wire format into domain types (adding display
concerns such as the icon category), and `tauri-gateway.ts` is only invoke → validate → map. `tauri-gateway.test.ts`
runs it on DTOs captured from a real run (`contract.fixture.json`, regenerated with the engine test). `infrastructure/fake`
is an in-memory backend with believable price histories, seeded with a fixed PRNG so the demo is the same on every load;
its `demo` controls force a scenario (`demo`, `healthy`, `empty`, `offline`, `error`, `slow`, or `?scenario=` in the URL)
and Settings shows them only when the fake is in use. `create-gateway.ts` picks one, so the UI runs in a plain browser
(`pnpm dev:web`) and tests need no Rust.

- `shared/application/query-keys.ts` holds the TanStack Query keys, so a mutation in one context refreshes what another shows.
- Links containing `mercadolivre` fail the fake preview as blocked and links containing `sem-preco` as price not found.
- The one generated component adapted by hand: `components/ui/sonner.tsx` reads our theme store instead of `next-themes`.

## Patterns

| Pattern               | Where                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------- |
| Boundary + suspense   | `QueryBoundary`: screens read with `useSuspenseQuery` and render the happy path        |
| Presenter per state   | `shared/ui/health-view.ts`: label, colour token and icon per state, no `if` chains in cards |
| Port + adapters       | `domain/gateway.ts` implemented by `infrastructure/tauri` and `infrastructure/fake`    |
| Factory               | `infrastructure/create-gateway.ts` picks the adapter; `app/providers` injects it        |
| Compound components   | `WatchRow.*`, `PriceChart.*`                                                           |
| Optimistic mutation   | add, pause, archive: snapshot, apply, roll back, reconcile                             |
| Event bridge          | one subscription at the root patches the Query cache from backend events               |
| Error toast           | a failed mutation toasts its pt-BR `errorText` once (`App.tsx`); `meta: { inlineError: true }` shows it in the form instead (Telegram setup) |

## Live updates

One subscription at the root (`app/providers/LiveUpdates` → `useLiveUpdates`) listens through `Gateway.subscribe` to the
shell's `watch://changed` event and invalidates the affected queries (items, item pages, alerts, stores, diagnostics). No
polling. Resync on window focus.

## Native integration

- **Tray and close:** closing hides the window; quitting is explicit. A badge counts items that need attention.
- **Notifications:** OS notification when an alert fires, with an action that opens the product page in the default browser
  through a dedicated command (`open_page`, via `shared/gateway/open-page.ts`) that only accepts URLs already stored on
  an offer or just previewed.
- **Clipboard:** pasting a link into "add" is the primary flow.
- **Images:** the backend caches each product image locally; the UI shows the cached file, with a category icon as fallback.
