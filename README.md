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

Get the latest `Baixou_<version>_amd64.AppImage` from the [Releases page](../../releases/latest). Linux only for now.

```bash
sudo pacman -S --needed fuse2   # Arch-based (CachyOS, Manjaro); on other distros install libfuse2
chmod +x Baixou_*.AppImage
./Baixou_*.AppImage
```

Keep the file in a fixed folder: "Abrir com o computador" points at its path. To update, quit from the tray icon and
replace the file; your data stays. On GNOME the tray icon needs the AppIndicator extension. The build is not signed, so
the system may warn you. Check it against `SHA256SUMS` on the release if you like.

## Build from source

You need Rust (see `rust-toolchain.toml`), Node (see `.nvmrc`), pnpm and the [Tauri system libraries](https://v2.tauri.app/start/prerequisites/).

```bash
pnpm install
pnpm run doctor   # diagnose the machine (`pnpm doctor` is pnpm's own command)
pnpm dev          # desktop app
pnpm dev:web      # UI only, in a browser, on fake data
pnpm check        # everything CI runs
pnpm build        # AppImage in target/release/bundle/appimage/
```

The design is in [docs/](docs/README.md); the rules for contributors (and AI agents) are in [AGENTS.md](AGENTS.md).

## Use it responsibly

Baixou reads public product pages the way a browser does, for personal use and at a low rate. It is not affiliated with
any store. Stores' terms of use differ and are your responsibility; do not turn the check frequency up or use it to
collect data at scale. Prices shown can be wrong or stale: confirm on the store before you buy.

## License

[MIT](LICENSE) © Lucas Pedro da Hora

The app icon and the illustrations were generated with Gemini and are provided as is, without any claim over them.
