// Builds `latest.json`, the file the in-app updater reads: `node scripts/update-manifest.mjs vX.Y.Z <dir-with-.sig-files>`.
// Each `<installer>.sig` (written by `tauri build` when it signs) says which platform that installer is for.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [tag, dir] = process.argv.slice(2);
if (!/^v\d+\.\d+\.\d+$/.test(tag ?? '') || !dir) {
  console.error('usage: update-manifest.mjs vX.Y.Z <dir-with-.sig-files>');
  process.exit(1);
}

const repo = process.env.GITHUB_REPOSITORY ?? 'Lusk1nha/baixou';
const platformOf = (file) =>
  file.endsWith('.AppImage.sig')
    ? 'linux-x86_64'
    : file.endsWith('-setup.exe.sig')
      ? 'windows-x86_64'
      : null;

const platforms = {};
for (const file of readdirSync(dir)) {
  const platform = platformOf(file);
  if (!platform) continue;
  platforms[platform] = {
    signature: readFileSync(join(dir, file), 'utf8').trim(),
    url: `https://github.com/${repo}/releases/download/${tag}/${file.slice(0, -'.sig'.length)}`,
  };
}
if (Object.keys(platforms).length === 0) {
  console.error(`no signatures in ${dir}`);
  process.exit(1);
}

console.log(
  JSON.stringify(
    { version: tag.slice(1), notes: '', pub_date: new Date().toISOString(), platforms },
    null,
    2,
  ),
);
