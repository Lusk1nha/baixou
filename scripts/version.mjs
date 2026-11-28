// One version, every place that carries it. `node scripts/version.mjs set 0.2.0` edits them all (and the lockfile);
// `node scripts/version.mjs check [v0.2.0]` fails when they disagree, or disagree with the tag (CI and the release).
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

if (command === 'set') {
  if (!/^\d+\.\d+\.\d+$/.test(arg ?? '')) fail('usage: version.mjs set X.Y.Z');
  for (const [file, pattern] of Object.entries(places)) {
    writeFileSync(file, readFileSync(file, 'utf8').replace(pattern, `$1${arg}$3`));
  }
  execFileSync('cargo', ['update', '--workspace', '--offline'], { stdio: 'inherit' });
  console.log(
    `Version is ${arg}. Next: commit, merge, then \`git tag v${arg} && git push origin v${arg}\`.`,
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
  fail('usage: version.mjs set X.Y.Z | check [vX.Y.Z]');
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
