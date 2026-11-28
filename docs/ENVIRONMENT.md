# Development environment, targets and sharing

Goal: **clone, run one command, and it works**. Dev and production use the same paths.

## Targets

| OS                     | Dev        | Release                     |
| ---------------------- | ---------- | --------------------------- |
| Linux (Manjaro/Ubuntu) | ✅ primary | AppImage (+ deb if wanted)  |
| Windows 10/11          | ✅         | MSI/NSIS                    |
| macOS                  | ⏳ later   | dmg                         |

## Pinned in the repository

`rust-toolchain.toml`, `.nvmrc` + `packageManager`, `Cargo.lock` and `pnpm-lock.yaml` committed, a central
`[workspace.dependencies]` catalog.

## First run (arrives with Phase 1)

```bash
pnpm install
pnpm run doctor  # diagnoses the machine, prints the install command per OS (`pnpm doctor` is pnpm's own)
pnpm dev       # tauri dev
pnpm dev:web   # UI only, in a browser, with the fake gateway (no Rust)
pnpm check     # everything CI runs
pnpm run audit # known vulnerabilities in npm and Rust dependencies (`pnpm audit` is pnpm's own)
pnpm fake-store  # local store pages with scripted prices, blocks and failures (Phase 3)
```

`pnpm fake-store` serves http://127.0.0.1:4545 with product pages whose prices change on each request, plus a blocked
page, a bot page, a page without a price, one out of stock, a 404 and a redirect home. Paste those links into the desktop
app to exercise the real engine with no store involved. `cargo test -p baixou --test engine -- --ignored --nocapture`
runs the same wiring as the app against it (and one real store) and prints the DTOs the frontend receives (with
`BAIXOU_DATA_DIR=<dir>` it keeps that database, so the desktop app can be opened on it with the same variable);
`cargo test -p source-store --test live -- --ignored --nocapture` reads the users' real stores once. Never loop them.
For dev runs, `BAIXOU_DATA_DIR=.baixou-data pnpm dev` keeps the database out of the OS data folder.

Logs go to the console and to `<data dir>/logs/baixou.<date>.log` (daily, 7 days kept). `RUST_LOG=debug` adds one line per
HTTP fetch (host, status, size); hosts only, never query strings, tokens or page content.

`doctor` checks rustc/cargo, node/pnpm, Tauri system libs per OS (WebKitGTK on Linux, WebView2 on Windows) and the
tray prerequisites (AppIndicator on GNOME).

## Where data lives

Tauri's path API only (`app_data_dir`, `app_config_dir`), never a hard-coded `~/`. `BAIXOU_DATA_DIR` overrides it
for dev and tests (git-ignored `.baixou-data/`).

## Sharing with family

The plan is to hand over **built files directly**, not to publish anywhere:

1. Build the installer on each OS (CI builds both and keeps them as private workflow artifacts; or build locally).
2. Send the file to the person (messaging app, shared drive).
3. They install it, open the app, optionally paste a Telegram bot token and chat id in Settings.

Consequences that shape the design:

- **Each install is independent**: its own database, its own watchlist, its own Telegram setup. No accounts, no server.
- **No auto-update** and no update check. A new version means sending a new file. Migrations are forward-only, and the
  database is backed up before a schema change, so installing over an old version is safe.
- **Unsigned builds**: Windows SmartScreen and some Linux setups will warn. Tell the recipient what to expect.
- **Telegram setup must be gentle**: Settings explains the 3 steps (create a bot with @BotFather, send it a message, paste
  the token) and has a "send test message" button. Desktop notifications work with zero setup, so Telegram is optional.
- **Mercado Livre API app** (if S4 requires one): decide whether each person creates their own or the author's is shared;
  see SOURCES.md.
- If the repository ever becomes public or the app is distributed beyond family, revisit: code signing, licence file,
  and the stores' terms of use.

## CI (Phase 1)

GitHub Actions on Linux and Windows: format, lint, typecheck, tests, and an installer build per OS uploaded as a private
artifact. No security gates for now (see SECURITY.md). The repository is private.
