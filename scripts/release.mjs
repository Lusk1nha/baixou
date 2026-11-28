// Starts a release with one command: `pnpm release patch|minor|major|X.Y.Z [--dry-run]`.
// Works on a throwaway checkout of origin/main, so the branch and the changes you have open do not matter. It bumps
// the version everywhere, opens the PR and turns on auto-merge; when CI passes, GitHub merges it and release.yml builds
// the draft release (docs/RELEASING.md). Needs `gh` logged in.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [spec, flag] = process.argv.slice(2);
const dry = flag === '--dry-run';
if (!spec || (flag && !dry)) {
  console.error('usage: pnpm release patch|minor|major|X.Y.Z [--dry-run]');
  process.exit(1);
}

// This checkout's version.mjs, run inside the throwaway tree (it edits files relative to the working directory).
const versionScript = join(dirname(fileURLToPath(import.meta.url)), 'version.mjs');
const out = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8' }).trim();
const loud = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });

out('gh', ['auth', 'status']);
loud('git', ['fetch', '--quiet', '--tags', 'origin', 'main']);
const previous = out('git', ['describe', '--tags', '--abbrev=0', 'origin/main']);

const dir = mkdtempSync(join(tmpdir(), 'baixou-release-'));
const tree = join(dir, 'tree');
loud('git', ['worktree', 'add', '--quiet', '--detach', tree, 'origin/main']);
const cleanup = () => {
  loud('git', ['worktree', 'remove', '--force', tree]);
  rmSync(dir, { recursive: true, force: true });
};
try {
  loud('node', [versionScript, 'set', spec], tree);
  const version = out('node', [versionScript, 'print'], tree);
  const tag = `v${version}`;
  loud('node', [versionScript, 'check'], tree);
  if (out('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`]))
    throw new Error(`${tag} already exists`);

  if (dry) {
    console.log(`\nDry run: would open "chore: release ${version}" with:`);
    loud('git', ['diff', '--stat'], tree);
    cleanup();
    process.exit(0);
  }

  const branch = `release/${tag}`;
  loud('git', ['switch', '--quiet', '-c', branch], tree);
  loud('git', ['commit', '--quiet', '-am', `chore: release ${version}`], tree);
  loud('git', ['push', '--quiet', '-u', 'origin', branch], tree);

  const changes = out(
    'git',
    ['log', '--no-merges', '--format=- %s', `${previous}..origin/main`],
    tree,
  );
  const body = `Version bump to **${version}**. Merging builds the draft release by itself (\`release.yml\`); then read it, try an installer and publish.\n\n### Since ${previous}\n\n${changes}\n`;
  const url = out(
    'gh',
    [
      'pr',
      'create',
      '--base',
      'main',
      '--head',
      branch,
      '--title',
      `chore: release ${version}`,
      '--body',
      body,
    ],
    tree,
  );
  console.log(`\n${url}`);

  try {
    out('gh', ['pr', 'merge', url, '--auto', '--merge']);
    console.log('Auto-merge is on: it merges when CI passes, then the draft release builds.');
  } catch {
    console.log(
      'Could not turn on auto-merge (is it enabled in the repository settings?): merge the PR by hand.',
    );
  }
  console.log(`Then publish the draft "${tag}" on the releases page.`);
} catch (error) {
  cleanup();
  fail(error instanceof Error ? error.message : String(error));
}
cleanup();

function fail(message) {
  console.error(message);
  process.exit(1);
}
