# Project rules — Baixou

Single source of rules for any AI agent (Claude, Codex, Cursor) and for people. `CLAUDE.md` imports this file.

Personal price tracker: Tauri 2 desktop app, Rust core (`crates/`), React + Vite + TypeScript frontend, one SQLite file, no
server. The design in `docs/` is the source of truth: start at `docs/README.md`; the current phase is in the table in
`docs/PLAN.md`; decisions and their triggers are in `docs/DECISIONS.md`.

## Before writing code

1. Read the phase and its "Done when" in `docs/PLAN.md`, and the doc of the area (ARCHITECTURE, SOURCES, DATA, FRONTEND, SCREENS).
2. Find the most similar file that already exists and follow its shape. The first file of each kind becomes the model.
3. Do not build outside the current phase; what is out has a trigger in `docs/DECISIONS.md`.

**Never without an explicit request:** add a dependency, edit an applied migration, disable a lint, use `any`, `@ts-ignore`,
`eslint-disable` or `.skip`, create a layer or folder outside the documented layout.

## Rules that are easy to forget

- **pnpm only** (`pnpm`, `pnpm dlx`), never npm/npx.
- **Update the "Current state" table in `docs/PLAN.md`** when an item is finished (✅ / ⚠️ with the gap / ❌).
- A task is done when its check was **run and looked at**, not inferred from the code.
- Wrong or outdated doc: fix it in the same commit as the code.
- Conventional Commits in English (`feat(sources): …`, `fix(scheduler): …`, `docs: …`); one branch per phase.
- English for code, comments, docs and commits; UI strings are pt-BR and live only in `strings.ts`
  (the only exception: what the backend shows with the window closed, notifications and tray menu, in the shell's `texts.rs`).
- **Speed and UI/UX quality come first.** Ship a visible, polished slice before building the next layer.
- **Be gentle with stores.** Rate limits, jitter, the circuit breaker and low check frequency are product rules, not optimisations to remove.
- Never commit tokens, `.env` files or a user's database. Security is intentionally light (`docs/SECURITY.md`).

## Conceptual decisions (no test catches these)

- **Expected outcomes are values.** Blocked, out of stock and price not found are `CheckOutcome` variants, stored and shown; only
  bugs and broken infrastructure are errors.
- **Alerts only fire from a fresh, sane read.** Never from stale data, never from a `Suspicious` jump.
- **No alert lost, none duplicated:** alerts are written in the check's transaction and delivered by the notifier task (outbox).
- **Never delete history:** archive or mark bought.
- **Never hold a database transaction across network I/O.**
- **Every port has a fake**, and the app must keep running with fakes only (`pnpm dev:web`, fake store).

## Architecture guardrails

- Rust: `watch` (domain + application) never depends on `tauri`, `rusqlite`/`sqlx`, `reqwest`/`wreq` or any parser. Adapters
  implement its ports. The shell is the only composition root and the only place with DTOs and `AppError` mapping.
- `watch` exports a facade from `lib.rs` (use cases, DTOs, ports); domain internals are `pub(crate)`.
- One repository per aggregate root, no `find_all`; screens read through `storage-sqlite` queries that return DTOs.
- Money is integer minor units plus an ISO currency code. Never floats.
- Avoid `unwrap`/`expect` outside tests.
- Frontend (layers enforced by ESLint, `docs/FRONTEND.md`): pure `domain/` (no React, no I/O); `infrastructure/` adapters of the
  `Gateway` port, imported only by `app/`; features are bounded contexts (`domain/`, `application/`, `ui/`) that talk through
  `index.ts`; only `application/` calls the gateway; shadcn components in `src/components/ui` are used, not re-created; colours only through tokens in `theme.css`;
  no manual memoisation (React Compiler); every list has loading, empty and error.
- **A beautiful, well-designed product is a requirement**, not polish: every state designed, light and dark, keyboard reachable,
  text that helps (quality bar in `docs/FRONTEND.md`).
- No `dangerouslySetInnerHTML`; page content is never rendered as HTML.
