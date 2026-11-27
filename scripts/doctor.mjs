// Diagnoses the machine and prints what is missing, with the install command per OS.
import { execFileSync } from 'node:child_process';
import { platform } from 'node:os';

const os = platform();
let failed = false;

function run(cmd, args) {
  try {
    return execFileSync(cmd, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

function check(name, ok, detail, fix, required = true) {
  const mark = ok ? '✔' : required ? '✘' : '!';
  console.log(`${mark} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok && fix) console.log(`    ${fix}`);
  if (!ok && required) failed = true;
}

const rustc = run('rustc', ['--version']);
check(
  'Rust',
  rustc,
  rustc,
  'Install rustup: https://rustup.rs (the toolchain is pinned in rust-toolchain.toml)',
);

const node = process.versions.node;
check(
  'Node >= 26',
  Number(node.split('.')[0]) >= 26,
  `v${node}`,
  'Install the version in .nvmrc (nvm install)',
);

const pnpm = run('pnpm', ['--version']);
check('pnpm', pnpm, pnpm, 'Run: corepack enable');

if (os === 'linux') {
  const webkit = run('pkg-config', ['--modversion', 'webkit2gtk-4.1']);
  check(
    'WebKitGTK 4.1',
    webkit,
    webkit,
    'Arch/Manjaro: sudo pacman -S webkit2gtk-4.1 · Debian/Ubuntu: sudo apt install libwebkit2gtk-4.1-dev build-essential libssl-dev libayatana-appindicator3-dev librsvg2-dev',
  );
  const gnome = (process.env.XDG_CURRENT_DESKTOP ?? '').includes('GNOME');
  if (gnome) {
    const enabled = run('gnome-extensions', ['list', '--enabled']) ?? '';
    const appIndicator = /appindicator/i.test(enabled);
    check(
      'Tray on GNOME',
      appIndicator,
      appIndicator
        ? 'AppIndicator extension enabled'
        : 'GNOME needs the AppIndicator extension to show tray icons',
      'Install "AppIndicator and KStatusNotifierItem Support" (extensions.gnome.org/extension/615)',
      false,
    );
  }
}

if (os === 'win32') {
  check(
    'WebView2',
    true,
    'ships with Windows 10/11; install it from Microsoft if the app does not open',
    null,
    false,
  );
}

console.log(failed ? '\nSomething required is missing.' : '\nAll set. Run: pnpm dev');
process.exit(failed ? 1 : 0);
