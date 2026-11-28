# Releasing

A release is a tag. CI builds the installers; publishing the draft is what reaches people (and the AUR).

## Cutting a release

1. `node scripts/version.mjs set 0.2.0` edits every place that carries the version (`package.json` ×2, `tauri.conf.json`,
   `[workspace.package]` and the lockfile). `node scripts/version.mjs check` fails when they disagree; CI runs it.
2. Commit, open a PR, merge. Use `pnpm check` first.
3. `git tag v0.2.0 && git push origin v0.2.0`. `release.yml` refuses a tag that does not match the version, then builds
   on `ubuntu-24.04` and creates a **draft** release with `Baixou_<v>_amd64.AppImage`, the `.deb`, the `.rpm` and
   `SHA256SUMS`, with generated notes.
4. Read the draft, try an installer, **publish it**. Publishing triggers `aur.yml`, and from then on
   `releases/latest` (what the app's daily update check reads) points at it.

v0.2.1 is the first release built by this pipeline with all three Linux formats; the READMEs no longer carry the
"NOTE" about availability. The AUR line in them still says "not published yet" until the package exists.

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
