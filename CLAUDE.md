# Baixou

Personal price tracker: Tauri 2 + Rust backend, React + Vite + TypeScript frontend. The design lives in `docs/` and is the
source of truth (start at `docs/README.md`).

## Rules that are easy to forget

- **pnpm only**, never npm/npx.
- **Update the "Current state" table in `docs/PLAN.md`** whenever a plan item is finished (✅ / ⚠️ with the gap in Notes / ❌).
- A task is done when its **Verify** step passes: run it and look at the output, do not infer it from the code.
- **Conventional Commits in English** (`feat(sources): …`, `fix(scheduler): …`, `docs: …`); one branch per phase.
- English for code, comments, docs and commits; UI strings are pt-BR and live in one catalog (`src/shared/strings.ts`).
- If a design doc is wrong or outdated, fix the doc in the same commit as the code.
- New dependency: justify it (what the stdlib or an existing dependency cannot do).
- **Be gentle with stores.** Rate limits, jitter and low check frequency are a product rule, not an optimisation to remove.
- Never commit tokens, `.env` files or a user's database. Telegram tokens are stored per user in the app's settings.

## Architecture guardrails (to be enforced by lint and tests as the code lands)

- Rust: `domain`/`application` crates never depend on `tauri`, `sqlx`, `reqwest`/`wreq` or any scraper. `unwrap`/`expect`/
  `panic`/`println!` are denied outside tests. DTOs and `AppError` mapping live only in the shell.
- Money is integer minor units plus an ISO currency code. Never floats.
- Frontend layers per feature: `presentation → application → infrastructure`; `domain` imports nothing. Only
  `infrastructure/` touches generated bindings or `@tauri-apps/*`.
- Logs never contain tokens or full product URLs with query strings.
