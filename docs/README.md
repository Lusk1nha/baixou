# Baixou docs

These documents are the **source of truth** for the design. If a doc is wrong or outdated, fix it in the same commit as the code.

| Doc                                | Read it for                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| [ARCHITECTURE.md](ARCHITECTURE.md) | The Rust core: crates, domain, use cases, patterns, background tasks, errors   |
| [SOURCES.md](SOURCES.md)           | Where prices come from, outcomes and health, fetch ladder, discovery, flights  |
| [DATA.md](DATA.md)                 | SQLite: tables, outbox, retention, never deleting                              |
| [FRONTEND.md](FRONTEND.md)         | Design direction, quality bar, stack (shadcn on Base UI), feature-first layout |
| [SCREENS.md](SCREENS.md)           | Routes, what each screen shows, the states every screen handles                |
| [THEME.md](THEME.md)               | Colours in one file: layers, tokens, light and dark                            |
| [SECURITY.md](SECURITY.md)         | The few cheap basics we keep (security is intentionally light)                 |
| [ENVIRONMENT.md](ENVIRONMENT.md)   | Dev setup, fakes, targets, sharing builds with family                          |
| [RELEASING.md](RELEASING.md)       | Cutting a release, what it ships, the AUR package                              |
| [DECISIONS.md](DECISIONS.md)       | Decisions (D1…), why, and the trigger to revisit                               |
| [PLAN.md](PLAN.md)                 | Phases, scope, **current state table**                                         |
| [spikes.md](spikes.md)             | Spike results                                                                  |

Rules for writing code (people and AI agents): [`AGENTS.md`](../AGENTS.md).

Reading order for someone new: `ARCHITECTURE` → `DECISIONS` → `PLAN` → the doc of the area.

Language: docs and code in English, UI in pt-BR.
