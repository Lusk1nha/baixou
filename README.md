# Baixou

A price tracker that lives in your system tray. Paste a product link, set a goal, and Baixou checks the store on its own,
keeps the price history on your machine and tells you when it drops, by desktop notification and, if you want, Telegram.

- **Private by design:** no server, no account. Everything is one SQLite file on your computer.
- **Gentle with stores:** one request at a time per store, a gap with jitter, low frequency (every 3 h or more) and a
  circuit breaker that backs off when a store pushes back.
- **Same product, other stores:** finds the product elsewhere and lets you confirm before it is watched.
- **Flights:** watches a route on Google Flights.
- UI in Brazilian Portuguese. Built with Tauri 2, Rust, React and TypeScript.

## Download

Pick what matches your system. All files are on the [Releases page](../../releases/latest); the app is Linux only for now.

**Arch, CachyOS, Manjaro, EndeavourOS** (AUR):

```bash
yay -S baixou-bin    # or paru
```

**Debian, Ubuntu and relatives** (`.deb`), **Fedora and relatives** (`.rpm`):

```bash
sudo apt install ./Baixou_*_amd64.deb
sudo dnf install ./Baixou-*.rpm
```

**Any other distro or no root** (AppImage):

```bash
sudo pacman -S --needed fuse2   # Arch-based; on other distros install libfuse2
chmod +x Baixou_*.AppImage
./Baixou_*.AppImage
```

Keep the AppImage in a fixed folder: "Abrir com o computador" points at its path (the packages install to
`/usr/bin/baixou`, so they have no such catch).

- **Tray:** on GNOME the tray icon needs the AppIndicator extension (`gnome-shell-extension-appindicator`; Ubuntu
  ships it). KDE works out of the box.
- **Verify:** `sha256sum -c --ignore-missing SHA256SUMS` next to the downloaded files. The builds are not signed, so the
  system may warn you.
- **Updating:** once a day the app checks for a newer release and shows a card under the top bar. With the AUR package
  it is `yay -Syu`; with a `.deb` or `.rpm`, install the new file over the old; with the AppImage, quit from the tray
  icon and replace the file. Your data stays.
- Windows and macOS: no installer yet.

## Build from source

You need Rust (see `rust-toolchain.toml`), Node (see `.nvmrc`), pnpm and the [Tauri system libraries](https://v2.tauri.app/start/prerequisites/).

```bash
pnpm install
pnpm run doctor   # diagnose the machine (`pnpm doctor` is pnpm's own command)
pnpm dev          # desktop app
pnpm dev:web      # UI only, in a browser, on fake data
pnpm check        # everything CI runs
pnpm build        # AppImage, .deb and .rpm in target/release/bundle/
```

The design is in [docs/](docs/README.md); the rules for contributors (and AI agents) are in [AGENTS.md](AGENTS.md); how a
release is cut and how the AUR package is kept is in [docs/RELEASING.md](docs/RELEASING.md).

## Use it responsibly

Baixou reads public product pages the way a browser does, for personal use and at a low rate. It is not affiliated with
any store. Stores' terms of use differ and are your responsibility; do not turn the check frequency up or use it to
collect data at scale. Prices shown can be wrong or stale: confirm on the store before you buy.

## License

[MIT](LICENSE) © Lucas Pedro da Hora

The app icon and the illustrations were generated with Gemini and are provided as is, without any claim over them.
