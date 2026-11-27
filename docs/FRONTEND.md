# Frontend

React + Vite + TypeScript (strict), inside the Tauri webview. Same stack and conventions as `ouvidinho` so the author
can carry patterns across: Tailwind 4, CSS-variable tokens with `data-theme`, TanStack Query, zod at the IPC boundary,
zustand for UI-only state. Calm and dense, made for glancing at a list of prices.

## Stack

| Need           | Choice                                                                                 |
| -------------- | -------------------------------------------------------------------------------------- |
| Base           | React, Vite, TypeScript strict                                                         |
| Styling        | Tailwind 4, tokens as CSS variables                                                    |
| Components     | shadcn on Base UI, copied from `ouvidinho/packages/ui` (no cross-repo dependency)      |
| Server state   | TanStack Query                                                                         |
| IPC contract   | `tauri-specta` generated `bindings.ts` + zod validation at the boundary                |
| UI state       | zustand (theme, selection, filters) and nothing that belongs to the backend            |
| Routing        | TanStack Router, typed search params                                                   |
| Charts         | one small chart lib (decided in Phase 5); price history is a line chart per item       |
| Tests          | vitest + Testing Library                                                               |

UI language: pt-BR, strings in one catalog (`shared/strings.ts`), structure ready for more.

## Layers (per feature)

```
src/
├── app/                  # providers, event bridge, error boundaries
├── features/
│   ├── watchlist/        # list, add/edit item, per-item alert rules
│   │   ├── domain/       #   zod schemas, types, pure functions (price delta, status labels)
│   │   ├── application/  #   hooks: useItems, useAddItem, usePause (TanStack Query)
│   │   ├── infrastructure/ # gateway: the only place that touches bindings.ts
│   │   └── presentation/ #   components and pages
│   ├── history/          # price chart + observations table for one item
│   ├── alerts/           # triggered alerts feed
│   └── settings/         # theme, intervals, Telegram, autostart, tray behaviour
└── shared/               # formatters (BRL), error catalog, test utils
```

Rules: `presentation → application → infrastructure`; `domain` imports nothing; components never import
`invoke`/bindings; each feature exposes a public `index.ts`.

## Gateway with a fake

Each feature has a gateway interface with a `tauriGateway` and an in-memory `fakeGateway`, composed in
`app/gateways.tsx`. The UI runs in a plain browser (`pnpm dev:web`) with fake prices, so UI work and tests need no Rust.

## Screens

- **Watchlist** (home): rows with name, store/route, current price, change since the last check and over 7 days,
  lowest price ever, status (active / paused / needs attention), and a sparkline. Add by pasting a link.
- **Item**: full price chart, observation table, alert rules, "check now", and the last failures with a plain-language reason.
- **Alerts**: what fired and when.
- **Settings**: check intervals, tray/close behaviour, autostart, Telegram setup with a "send test message" button, export.
- **Flights** (Phase 7): a form for origin, destination, date window and passengers; results show the cheapest day found.

## Live updates

A single **EventBridge** subscribes to typed backend events (`PriceObserved`, `CheckFailed`, `AlertTriggered`) and patches the
Query cache. No polling. Resync on window focus.

## Native integration

- **Tray and close:** closing hides the window; quitting is explicit. Behaviour is a setting.
- **Notifications:** OS notification when an alert fires, with a button that opens the product page in the default browser
  through a dedicated command that only accepts URLs already stored on a watch item.
- **Clipboard:** pasting a link into "add" is the primary flow.
