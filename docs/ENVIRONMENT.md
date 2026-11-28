# Development environment, targets and sharing

Goal: **clone, run one command, and it works**. Dev and production use the same paths.

## Targets

| OS                     | Dev        | Release                     |
| ---------------------- | ---------- | --------------------------- |
| Linux (Manjaro/CachyOS)| ✅ primary | AppImage (`pnpm build`)     |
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
`cargo test -p source-store --test live -- --ignored --nocapture` reads the users' real stores once, and
`BAIXOU_DATA_DIR=<dir> cargo test -p baixou --test journey -- --ignored --nocapture` walks a user's journey on real
stores (preview, add, search the others, accept what the review card ticks, the links that must fail politely;
`BAIXOU_JOURNEY_URLS` replaces the products), about 50 requests over 10 minutes. Never loop them.
For dev runs, `BAIXOU_DATA_DIR=.baixou-data pnpm dev` keeps the database out of the OS data folder.

Logs go to the console and to `<data dir>/logs/baixou.<date>.log` (daily, 7 days kept). `RUST_LOG=debug` adds one line per
HTTP fetch (host, status, size); hosts only, never query strings, tokens or page content.

`doctor` checks rustc/cargo, node/pnpm, Tauri system libs per OS (WebKitGTK on Linux, WebView2 on Windows) and the
tray prerequisites (AppIndicator on GNOME).

## Where data lives

Tauri's path API only (`app_data_dir`, `app_config_dir`), never a hard-coded `~/`. `BAIXOU_DATA_DIR` overrides it
for dev and tests (git-ignored `.baixou-data/`).

## Sharing with family

Anyone can download the AppImage from the GitHub release (see the last bullet below); handing over a **built file directly** still works:

1. Build locally: `pnpm build` writes `target/release/bundle/appimage/Baixou_<version>_amd64.AppImage` (Linux only for
   now: the users are on Arch-based desktops; a Windows build waits for someone on Windows).
2. Send the file to the person (messaging app, shared drive).
3. They run it (below), and optionally connect Telegram in Settings.

What the recipient does on an Arch-based desktop (CachyOS, Manjaro), in pt-BR to paste into the message:

```text
1. Se ainda não tiver: sudo pacman -S --needed fuse2
2. Salve o arquivo Baixou_…AppImage numa pasta fixa (ex.: ~/Aplicativos) e dê permissão: chmod +x Baixou_*.AppImage
3. Abra com dois cliques (ou ./Baixou_*.AppImage). Ele fica no ícone da bandeja, perto do relógio.
4. Em Configurações, deixe "Abrir com o computador" ligado. Para receber no celular, siga "Telegram" ali mesmo.
Versão nova: substitua o arquivo pelo novo, com o Baixou fechado (Sair no ícone da bandeja). Seus dados ficam.
```

Autostart points at the AppImage's path, so it must stay where it was when "Abrir com o computador" was turned on.

Consequences that shape the design:

- **Each install is independent**: its own database, its own watchlist, its own Telegram setup. No accounts, no server.
- **No auto-update, only a notice** (D25): once a day the app asks GitHub for the latest release and, if it is newer,
  shows a banner ("Baixar" opens the releases page, "Depois" hides that version). The person swaps the file; migrations
  are forward-only, and the database is backed up before a schema change, so installing over an old version is safe.
- **Unsigned builds**: Windows SmartScreen and some Linux setups will warn. Tell the recipient what to expect.
- **Telegram setup must be gentle**: two steps in Settings (create a bot with @BotFather and paste its token; write "oi"
  to the bot and press "Já mandei", which finds the chat and greets it), then "Enviar teste" and "Desconectar". Desktop
  notifications work with zero setup, so Telegram is optional.
- **Mercado Livre API app** (if S4 requires one): decide whether each person creates their own or the author's is shared;
  see SOURCES.md.
- The repository is public under the MIT licence (`LICENSE`). Releases: push a `vX.Y.Z` tag (same as `tauri.conf.json`);
  `release.yml` builds the AppImage into a draft release, which is published by hand. Still open: code signing, and the
  stores' terms of use (the README tells users they are theirs).

## CI (Phase 1)

GitHub Actions on Linux and Windows: format, lint, typecheck, tests, and an installer build per OS uploaded as a private
artifact. No security gates for now (see SECURITY.md).
