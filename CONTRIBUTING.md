# Contributing

Thanks for looking. Baixou is a personal price tracker kept small on purpose; issues and pull requests are welcome, in
English or Portuguese (pode escrever em português).

For anything bigger than a fix, open an issue first so we agree on the shape before you spend the time.

## Run it

You need Rust (`rust-toolchain.toml`), Node (`.nvmrc`), pnpm and the
[Tauri system libraries](https://v2.tauri.app/start/prerequisites/).

```bash
pnpm install
pnpm run doctor   # tells you what the machine is missing
pnpm dev:web      # the whole UI in a browser on fake data: no Rust, no network
pnpm dev          # the desktop app, with the real engine
pnpm check        # format, lint, typecheck and every test: what CI runs
```

`pnpm dev:web` takes a scenario (`?scenario=empty|offline|error|slow|healthy|demo`) so every screen can be checked in its
states. `pnpm fake-store` serves a pretend store for the engine.

## Where things are

Start at [docs/README.md](docs/README.md): the design is the source of truth, and `docs/PLAN.md` says what is in scope now.
[AGENTS.md](AGENTS.md) holds the rules that apply to people and AI agents alike, and they are short:

- Rust: `watch` (domain and use cases) never depends on `tauri`, SQLite or an HTTP client; adapters implement its ports.
- Frontend: layers are enforced by ESLint; only `application/` talks to the gateway; colours come from `theme.css` tokens.
- UI text is Brazilian Portuguese and lives in `strings.ts`; code, comments, docs and commits are in English.
- Money is integer minor units, never floats. No `unwrap` outside tests. Every list has loading, empty and error states.
- Do not add a dependency, edit an applied migration, or disable a lint without asking first.

## Stores and being gentle

Rate limits, jitter, the circuit breaker and low check frequency are product rules, not optimisations to remove. A pull
request that makes Baixou hit a store harder will not be merged.

A new or changed store adapter comes with a test on a **saved page** (see `crates/source-store/tests/fixtures`), never the
live network. Tests that touch real stores are `#[ignore]`d and run by hand. Do not commit pages that carry personal data.

## Pull requests

- One topic per PR, with [Conventional Commits](https://www.conventionalcommits.org) in English (`feat(sources): …`,
  `fix(scheduler): …`, `docs: …`).
- `pnpm check` is green, and a visible change was looked at (light and dark, a narrow window, keyboard).
- A bug fix comes with a test that fails without it.
- A doc that the change makes wrong is fixed in the same PR.

By contributing you agree that your work is released under the [MIT license](LICENSE). Be kind: see the
[code of conduct](CODE_OF_CONDUCT.md). To report a vulnerability, see [SECURITY.md](SECURITY.md) instead of opening an issue.
