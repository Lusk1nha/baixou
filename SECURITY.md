# Security policy

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private reporting instead: on the repository page, **Security → Report a
vulnerability**. Say what you found, how to reproduce it and what it lets someone do.

This is a personal project: there is no service level, but reports are read and answered as soon as possible, and a fix
ships in the next release.

## What is supported

The latest release. Older ones are not patched; update instead (the app tells you when there is a newer version).

## What is worth reporting

Baixou has no server and no accounts, so the interesting surface is small:

- the Telegram bot token and the optional AI endpoint key, which are stored in the local SQLite file (owner-only
  permissions);
- what the app opens or requests on its own (store pages, the daily version check, the update page);
- the release files, their checksums and the AUR package;
- anything that lets a web page, a store response or a Telegram message run code or reach another file or address.

Not a vulnerability: a store blocking Baixou, a wrong price on a page, or something that needs an attacker who already
controls your account on your computer.

For the design decisions behind these choices, see [docs/SECURITY.md](docs/SECURITY.md).
