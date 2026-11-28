<p align="center">
  <img src="apps/desktop/src-tauri/icons/128x128.png" alt="" width="96" height="96">
</p>

<h1 align="center">Baixou</h1>

<p align="center">
  A price tracker that lives in your system tray.<br>
  <a href="README.pt-BR.md">Português</a> · English
</p>

<p align="center">
  <a href="https://github.com/Lusk1nha/baixou/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Lusk1nha/baixou/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Lusk1nha/baixou/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Lusk1nha/baixou?display_name=tag"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/Lusk1nha/baixou"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/watchlist-dark.jpg">
    <img alt="Baixou's watchlist, with demo data" src="docs/images/watchlist-light.jpg" width="820">
  </picture>
</p>

Paste a product link, set a goal, and Baixou checks the store on its own, keeps the price history on your machine and tells
you when it drops, by desktop notification and, if you want, Telegram. The interface is in Brazilian Portuguese and the
stores it knows best are Brazilian.

- **Private by design:** no server, no account. Everything is one SQLite file on your computer.
- **Gentle with stores:** one request at a time per store, a gap with jitter, low frequency (every 3 h or more) and a
  circuit breaker that backs off when a store pushes back.
- **Same product, other stores:** finds the product elsewhere and lets you confirm before it is watched.
- **Honest about prices:** an alert only fires from a fresh, sane read, never from stale data or a suspicious jump.
- **Flights:** watches a route on Google Flights.
- Built with Tauri 2, Rust, React and TypeScript.

## Download

Pick what matches your system. All files are on the [Releases page](https://github.com/Lusk1nha/baixou/releases/latest).

> [!NOTE]
> The `.deb`, the `.rpm` and the AUR package come with the first release built by the new pipeline. Until then, the AppImage
> is the build to use.

**Arch, CachyOS, Manjaro, EndeavourOS** (AUR, not published yet: new AUR registrations are closed for now, so use the
AppImage below until it is):

```bash
yay -S baixou-bin    # or paru; works once the package exists
```

**Debian, Ubuntu and relatives** (`.deb`), **Fedora and relatives** (`.rpm`):

```bash
sudo apt install ./Baixou_*_amd64.deb
sudo dnf install ./Baixou-*.rpm
```

**Any other distro, or no root** (AppImage):

```bash
sudo pacman -S --needed fuse2   # Arch-based; on other distros install libfuse2
chmod +x Baixou_*.AppImage
./Baixou_*.AppImage
```

Keep the AppImage in a fixed folder: "Abrir com o computador" points at its path (the packages install to
`/usr/bin/baixou`, so they have no such catch).

- **Verify:** `sha256sum -c --ignore-missing SHA256SUMS` next to the downloaded files. The builds are not signed, so the
  system may warn you.
- **Tray:** on GNOME the tray icon needs the AppIndicator extension (`gnome-shell-extension-appindicator`; Ubuntu
  ships it). KDE works out of the box.
- **Updating:** once a day the app checks for a newer release and shows a strip under the top bar. With the AUR package
  it is `yay -Syu`; with a `.deb` or `.rpm`, install the new file over the old; with the AppImage, quit from the tray
  icon and replace the file. Your data stays.
- Windows and macOS: no installer yet.

## First steps

1. **Add a product.** Paste its link in the box at the top of the list. Baixou reads the page, shows the price it found and
   suggests a goal (5%, 10% or 15% below today's price, or your own). Confirm, and it starts watching. It also looks for the
   same product in other stores and asks you before watching any of them.
2. **Leave it in the tray.** Closing the window only hides it; "Sair" in the tray menu quits. It checks each product every 6 hours
   by default (3, 6, 12 or 24 in Settings) and catches up after the computer sleeps.
3. **Get told.** When a goal is reached or a product hits its lowest price, you get a desktop notification and an entry in
   **Alertas**. Settings → Notifications can add Telegram.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/alerts-dark.png">
    <img alt="The alerts screen, with demo data" src="docs/images/alerts-light.png" width="720">
  </picture>
</p>

### Telegram (optional)

Each person makes their own bot, so nothing is shared: create one with [@BotFather](https://t.me/BotFather) and paste its
token in Settings → Notifications → Telegram. Write any message to your bot and press "Já mandei"; Baixou finds the chat and
says hello. "Enviar teste" sends a sample alert. The token lives only in your local database.

## Which stores work

| Store | Reads the price | Finds the same product |
| --- | --- | --- |
| Kabum, Amazon Brasil, Samsung Shop | yes | yes |
| Pichau, Terabyte, Carrefour | yes (through the page's standard product data; less tested) | yes |
| Magazine Luiza, Casas Bahia | no: they block automatic reading, so you **type the price** | opens a search page in your browser |
| Mercado Livre | no: it asks for a login, so you **type the price** | no |
| Any other store | often, when the product page publishes standard (schema.org) data | no |

Stores change without notice and can block a client at any time; when that happens Baixou says so and backs off instead of
retrying. Flights are read from Google Flights.

## Your data and your privacy

Everything is in one folder: `~/.local/share/br.com.lucasp.baixou/` (the database `baixou.sqlite` and a `logs/` folder with
the last 7 days). To back it up, quit the app and copy that folder. Before an update changes the database, a copy is made next
to it (`baixou.before-vN.sqlite`).

Baixou connects only to: the stores you watch, Google Flights if you watch a flight, Telegram if you connected it,
`api.github.com` once a day to look for a new version, and the AI endpoint if you turned the optional comparison on (a local
Ollama keeps it on your machine).

## Troubleshooting

- **No tray icon on GNOME:** install and enable the AppIndicator extension. The app keeps running; closing its window only
  hides it.
- **`error loading libfuse.so.2` when opening the AppImage:** install `fuse2` (Arch) or `libfuse2` (Debian, Ubuntu).
- **It does not open:** start it from a terminal (`./Baixou_*.AppImage` or `baixou`), and for more detail
  `RUST_LOG=debug baixou`. The log file is in the `logs/` folder above.
- **A store says "blocked":** the store is refusing automatic reads. Baixou backs off by itself; you can pause the store,
  try with the browser, or type the price by hand.
- **Something else:** [open an issue](https://github.com/Lusk1nha/baixou/issues/new/choose), in English or Portuguese.

## Uninstall

Turn off "Abrir com o computador" in Settings, then remove the app: `sudo pacman -Rns baixou-bin` (AUR),
`sudo apt remove baixou` (`.deb`), `sudo dnf remove baixou` (`.rpm`), or delete the AppImage together with
`~/.local/share/applications/baixou.desktop` and `~/.local/share/icons/hicolor/128x128/apps/baixou.png` (the AppImage
creates them on first run). Your data stays until you delete `~/.local/share/br.com.lucasp.baixou/`.

## Build from source

You need Rust (see `rust-toolchain.toml`), Node (see `.nvmrc`), pnpm and the [Tauri system libraries](https://v2.tauri.app/start/prerequisites/).

```bash
pnpm install
pnpm run doctor   # diagnose the machine (`pnpm doctor` is pnpm's own command)
pnpm dev          # desktop app
pnpm dev:web      # UI only, in a browser, on fake data (no Rust needed)
pnpm check        # everything CI runs
pnpm build        # AppImage, .deb and .rpm in target/release/bundle/
```

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). The design is in [docs/](docs/README.md), the
rules for contributors (and AI agents) in [AGENTS.md](AGENTS.md), how a release is cut and how the AUR package is kept in
[docs/RELEASING.md](docs/RELEASING.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Use it responsibly

Baixou reads public product pages the way a browser does, for personal use and at a low rate. It is not affiliated with
any store. Stores' terms of use differ and are your responsibility; do not turn the check frequency up or use it to
collect data at scale. Prices shown can be wrong or stale: confirm on the store before you buy.

## License

[MIT](LICENSE) © Lucas Pedro da Hora

The app icon and the illustrations were generated with Gemini and are provided as is, without any claim over them. The
screenshots use demo data.
