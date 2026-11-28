# Security

Deliberately light. Baixou is a personal tool with no login, no server and no shared data, so there is little to protect
and the effort goes into the product instead. The basics that cost almost nothing:

- **No secrets in git.** `.env*` is ignored; the Telegram token lives in the app's local settings, never in the repo.
- **The optional AI key** (D16, D22) is stored like the Telegram token, never shown back and sent only in a header, so
  `judge-llm` never formats a transport error. Only the two product listings are sent; with a local Ollama nothing
  leaves the machine.
- **The token is not shown back** in the UI after saving (masked, replace only) and is not written to logs. It is part
  of every Bot API URL, so `notify-telegram` never formats a transport error and only reports `notify.telegram_*` codes.
  It is checked to look like a bot token before any request, since it goes into the URL path.
- **Only `http(s)` links** are accepted when adding an item (rejects `file:` and the like).
- **Parsed prices are sanity-checked** (positive, finite, known currency) before being stored, so a broken page cannot
  write garbage into the history.
- **Pages are never rendered as HTML** in the UI; show text only.
- **A CSP is set** (`tauri.conf.json`): own scripts only, https images (store photos), IPC; `devCsp` adds what Vite needs.
- **One request that is not to a store:** the daily update check (`GET api.github.com/.../releases/latest`, no data
  sent). Only a plain `vX.Y.Z` from the answer is used; the page it opens is a constant, never GitHub's `html_url`.
- **Keep Tauri's defaults** (no `shell`/`fs` plugins exposed to the webview) and add a plugin only when a feature needs it.
- **Run `pnpm run audit` occasionally** (`pnpm audit --prod` + `cargo audit`; `pnpm audit` alone is pnpm's own command); no CI
  gate. Warnings from Tauri's GTK/DBus stack on Linux are expected and not ours to fix.

Not doing, on purpose: capability/CSP snapshot tests, webview isolation for fetching, outbound allowlists, keyring storage,
code signing. Revisit them only if the app is ever published or shared beyond a few people.
