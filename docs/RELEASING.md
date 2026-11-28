# Releasing

A release is a tag. CI builds the installers; publishing the draft is what reaches people (and the AUR).

## Cutting a release

One command, then one click:

1. `pnpm release patch` (or `minor`, `major`, or an exact `X.Y.Z`; add `--dry-run` to see what it would change). It works on
   a throwaway checkout of `origin/main`, so your branch and your open changes do not matter: it bumps the version in every
   place (`package.json` ×2, `tauri.conf.json`, `[workspace.package]` and the lockfile; `node scripts/version.mjs check`
   fails when they disagree and CI runs it), opens the PR with the commits since the last tag, and turns on auto-merge.
   It needs `gh` logged in and "Allow auto-merge" on in the repository settings.
2. When CI passes, GitHub merges the PR. That push to `main` starts `release.yml`: a small `gate` job reads the version,
   skips if it was already released, and otherwise builds on `ubuntu-24.04` and `windows-2025` and creates a **draft**
   release with `Baixou_<v>_amd64.AppImage`, the `.deb`, the `.rpm`, the Windows installer, `SHA256SUMS` and generated notes.
   The draft has **no tag yet**: nothing pushes one, so no token beyond the default is needed.
3. Read the draft, try an installer, **publish it**. Publishing creates the tag `vX.Y.Z` on the built commit, triggers
   `aur.yml`, and from then on `releases/latest` (what the app's daily update check reads) points at it.

If a build fails, fix what broke and press "Run workflow" on Release in the Actions tab: a leftover draft is replaced, a
published version is skipped. A release that was built by pushing a `vX.Y.Z` tag by hand (the old flow) is also skipped.

v0.2.1 is the first release built by this pipeline with all three Linux formats; the READMEs no longer carry the
"NOTE" about availability. The AUR line in them still says "not published yet" until the package exists.

## In-app updates and the signing key

An AppImage or Windows install updates itself from the app ("Atualizar agora", D25). It reads `latest.json` from the latest
published release, downloads the installer and checks its signature against the public key in `tauri.conf.json`
(`plugins.updater.pubkey`). `release.yml` signs the build when two repository secrets exist and attaches the `.sig` files and
`latest.json` (built by `scripts/update-manifest.mjs`); without them it builds unsigned and the app opens the releases page.

One-time setup, by the maintainer:

1. `pnpm --filter @baixou/desktop tauri signer generate -w ~/.baixou-updater.key` (choose a password). It prints the public
   key and writes the private one.
2. Put the public key in `apps/desktop/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).
3. Repository secrets (Settings → Secrets and variables → Actions): `TAURI_SIGNING_PRIVATE_KEY` (the content of the key
   file) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
4. **Keep a copy of the key file and its password outside GitHub.** Without them no build can be signed, and apps already
   installed would never update themselves again: everyone would have to reinstall by hand. Rotating the key has the same cost.

The first release that carries the updater is installed by hand; apps update themselves from the one after it. To test the
whole path, publish two releases in a row and update the older one.

A local `pnpm build` is unsigned (no key needed). To build the updater artifacts locally:
`TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.baixou-updater.key)" pnpm build --config src-tauri/tauri.updater.conf.json`.

## What each file is for

| File          | For                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------- |
| AppImage      | Any distro. Bundles its own glib, which is why it is built on 24.04 (22.04's crashed the tray on Manjaro). |
| `.deb`        | Debian, Ubuntu. Links the system's webkit2gtk and gtk3; declares the tray library it loads at run time.  |
| `.rpm`        | Fedora and relatives. Same idea as the `.deb`.                                                      |
| `SHA256SUMS`  | `sha256sum -c --ignore-missing SHA256SUMS`.                                                          |

The Windows installer (`*-setup.exe`, NSIS, per user, with `SHA256SUMS-windows`) is built by a second job after the Linux
one and is untested on a real machine (D27).

Not covered, on purpose: macOS, code signing (the system may warn), auto-update (D25, the app only
announces a new version).

## The AUR package (`baixou-bin`)

`packaging/aur/PKGBUILD` repackages the release's `.deb` (the app then runs on Arch's own webkit2gtk, not on a bundled
glib). `aur.yml` runs when a release is published: it sets `pkgver`, fills the checksums with `updpkgsums`, writes
`.SRCINFO` and pushes both to `ssh://aur@aur.archlinux.org/baixou-bin.git`.

One-time setup, by the maintainer (as of 2026-11-28 the AUR has registration closed for everyone, HTTP 503; watch
aur-general or the Arch news, and keep the README's "not published yet" note until the package exists):

1. Create an account on aur.archlinux.org.
2. `ssh-keygen -t ed25519 -f aur_key -N ''`. Put `aur_key.pub` in the AUR account (My Account → SSH Public Key).
3. Put the content of `aur_key` (the private one) in the repository secret `AUR_SSH_PRIVATE_KEY`
   (Settings → Secrets and variables → Actions), then delete the file.
4. Publish a release (or run the `AUR` workflow by hand with a tag). The first push creates the package.

Without the secret the workflow passes and does nothing. To publish the first version by hand instead:
`git clone ssh://aur@aur.archlinux.org/baixou-bin.git`, copy `PKGBUILD`, set `pkgver`, run `updpkgsums` and
`makepkg --printsrcinfo > .SRCINFO`, then commit and push.

Test the package without publishing (builds from a local `.deb`; edit `source=` in the copy to point at it):

```bash
cp -r packaging/aur /tmp/pkg && cd /tmp/pkg && makepkg -f --nodeps --skipchecksums
```

## What was and was not tested

Tested on Manjaro: the AppImage (opens, tray, database), the `PKGBUILD` built from a real `.deb` (contents, metadata,
the binary opens). Not tested: installing the `.deb` on Debian/Ubuntu, the `.rpm` on Fedora, the AUR push (needs the
maintainer's key), KDE.
