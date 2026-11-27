# Baixou

Personal price tracker (desktop, Tauri 2 + Rust + React). It watches products and, later, flights, keeps the price
history on your machine and tells you when something drops. Made for the author, a brother and maybe one more person:
no server, no accounts, nothing published. Design docs live in [docs/](docs/README.md).

**Status:** Phase 1 (foundation and UI shell). See the state table in [docs/PLAN.md](docs/PLAN.md).

```bash
pnpm install
pnpm run doctor   # diagnose the machine (`pnpm doctor` is pnpm's own command)
pnpm dev          # desktop app
pnpm dev:web      # UI only, in a browser
pnpm check        # everything CI runs
```
