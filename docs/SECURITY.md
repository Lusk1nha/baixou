# Security

Baixou is a small personal tool, but it fetches pages from the internet, stores a bot token and may be handed to
family. The stance: **local-only, least privilege, nothing sensitive in logs, no remote code, no telemetry.**

## Assets

| Asset                  | Sensitivity                           | Where                         |
| ---------------------- | ------------------------------------- | ----------------------------- |
| Telegram bot token     | **High** (send messages as the bot)   | SQLite `settings`             |
| Telegram chat id       | Medium                                | SQLite `settings`             |
| Watchlist              | Medium (interests, travel plans)      | SQLite                        |
| Price history          | Low                                   | SQLite                        |
| Logs                   | Must contain no tokens or full URLs   | `<data_dir>/logs`             |

## Threat model

In scope: a compromised or hostile **web page** that we fetch (we parse untrusted HTML/JSON); a compromised webview
abusing IPC; secrets leaking through logs or exports; tampered dependencies; a user pasting a malicious link.

Out of scope: malware already running as the same OS user. Blast radius is reduced, not eliminated.

## Controls

1. **Untrusted content stays in Rust.** Pages are fetched and parsed in the backend. The webview never loads store
   pages for display. Parsed values are validated (price range, currency allowlist, finite numbers) before storage.
   Page text is never rendered as HTML; no `dangerouslySetInnerHTML`.
2. **The hidden-webview fetch rung (SOURCES.md) is the sharp edge.** It loads third-party pages with JavaScript. It runs in
   a window with **no IPC capability at all** (a dedicated capability set that exposes zero commands), a fixed allowed
   host, and is destroyed after each check. It exists only if spikes S1/S2 show the cheaper rungs are not enough.
3. **Outbound allowlist by purpose.** Fetchers only request `https` URLs of items the user added (scheme checked,
   no `file:`/`ftp:`, no private or loopback addresses to avoid being pointed at the local network), plus
   `api.telegram.org`. Redirects are followed only within the same registrable domain, with a hop limit and a size cap.
4. **Tauri least privilege.** Capabilities per window, snapshot-tested so any widening is a visible diff. The webview
   gets our own commands/events, `notification`, `clipboard-write`. Not exposed: `shell`, `fs`, `http`, and `opener`
   with arbitrary URLs (opening a product page goes through our command, which accepts only stored item URLs).
5. **CSP.** `default-src 'self'`, `connect-src` limited to the IPC scheme, no `unsafe-inline`/`unsafe-eval`, fonts and
   assets bundled, DevTools off in release builds.
6. **Secrets.** The token is write-only in the UI (shown masked, replaced not revealed). The database file is
   created owner-only. Logs redact tokens by value and strip query strings from URLs. Moving the token to the OS keyring
   is a later hardening; the cost is a platform dependency per OS.
7. **Dependencies.** `cargo deny`, `cargo audit`, `pnpm audit` in CI; lockfiles committed.
8. **Sharing builds.** Builds are handed over directly (see ENVIRONMENT.md). Unsigned installers trigger OS warnings; say
   so to the recipient instead of telling them to disable protections. There is no auto-update, so no update channel to attack.

## Security tests

- Capabilities/CSP snapshot test.
- URL validation: rejects `file:`, loopback, private ranges, credentials in the URL.
- Parser fuzz-ish tests: hostile JSON-LD (huge numbers, wrong types, negative prices) never produces an observation.
- Log redaction: a test that runs a failing Telegram call and asserts the token is absent from the log output.
