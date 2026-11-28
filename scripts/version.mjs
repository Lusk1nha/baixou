// One version, every place that carries it. `node scripts/version.mjs set 0.2.0` (or `set patch|minor|major`) edits
// them all (and the lockfile); `print` shows the current one; `check [v0.2.0]` fails when they disagree, or disagree
// with the tag (CI and the release).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const json = /("version": ")([^"]+)(")/;
const places = {
  'package.json': json,
  'apps/desktop/package.json': json,
  'apps/desktop/src-tauri/tauri.conf.json': json,
  'Cargo.toml': /^(version = ")([^"]+)(")/m, // [workspace.package]; dependency versions are never at a line start
};

const [command, arg] = process.argv.slice(2);

const current = () => readFileSync('package.json', 'utf8').match(json)?.[2] ?? '';

/** `patch|minor|major` counts from the current version; `X.Y.Z` is taken as is. */
function resolve(spec) {
  if (/^\d+\.\d+\.\d+$/.test(spec ?? '')) return spec;
  const [major, minor, patch] = current().split('.').map(Number);
  if (spec === 'major') return `${major + 1}.0.0`;
  if (spec === 'minor') return `${major}.${minor + 1}.0`;
  if (spec === 'patch') return `${major}.${minor}.${patch + 1}`;
  return fail('usage: version.mjs set X.Y.Z|patch|minor|major');
}

if (command === 'print') {
  console.log(current());
} else if (command === 'set') {
  const version = resolve(arg);
  for (const [file, pattern] of Object.entries(places)) {
    writeFileSync(file, readFileSync(file, 'utf8').replace(pattern, `$1${version}$3`));
  }
  execFileSync('cargo', ['update', '--workspace', '--offline'], { stdio: 'inherit' });
  console.log(
    `Version is ${version}. Next: commit and merge it to main; the release builds itself (docs/RELEASING.md).`,
  );
} else if (command === 'check') {
  const found = Object.entries(places).map(([file, pattern]) => [
    file,
    readFileSync(file, 'utf8').match(pattern)?.[2],
  ]);
  if (arg) found.push(['the tag', arg.replace(/^v/, '')]);
  const versions = new Set(found.map(([, version]) => version));
  if (versions.size !== 1) {
    fail(`versions disagree:\n${found.map(([f, v]) => `  ${f}: ${v}`).join('\n')}`);
  }
  console.log(`Version ${[...versions][0]} everywhere.`);
} else {
  fail('usage: version.mjs set X.Y.Z|patch|minor|major | print | check [vX.Y.Z]');
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
