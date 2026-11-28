import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles/theme.css', 'utf8');

/** The declarations of every block that starts with `selector {` (light is `:root {`, dark is `.dark {`). */
function block(selector: string): Map<string, string> {
  const vars = new Map<string, string>();
  let start = css.indexOf(`\n${selector} {`);
  while (start !== -1) {
    const end = css.indexOf('\n}', start);
    for (const m of css.slice(start, end).matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
      vars.set(m[1] ?? '', (m[2] ?? '').trim());
    }
    start = css.indexOf(`\n${selector} {`, end);
  }
  return vars;
}

function linear(l: number, c: number, hue: number): number[] {
  const a = c * Math.cos((hue * Math.PI) / 180);
  const b = c * Math.sin((hue * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ].map((v) => Math.min(1, Math.max(0, v)));
}

function luminance(vars: Map<string, string>, name: string): number {
  let value = vars.get(name) ?? '';
  while (value.startsWith('var(')) value = vars.get(value.slice(4, -1)) ?? '';
  const m = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+|var\(--hue\))\)$/.exec(value);
  if (!m) throw new Error(`${name} is not a plain oklch colour: ${value}`);
  const hue = m[3] === 'var(--hue)' ? 260 : Number(m[3]);
  const [r = 0, g = 0, b = 0] = linear(Number(m[1]), Number(m[2]), hue);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(vars: Map<string, string>, fg: string, bg: string): number {
  const [hi, lo] = [luminance(vars, fg), luminance(vars, bg)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

/** Text tokens against every surface they sit on (WCAG AA, 4.5:1 for small text). */
const pairs: [string, string][] = [
  ['--muted-foreground', '--card'],
  ['--muted-foreground', '--background'],
  ['--price-down', '--card'],
  ['--price-down', '--price-down-bg'],
  ['--price-up', '--card'],
  ['--price-up', '--price-up-bg'],
  ['--status-ok', '--status-ok-bg'],
  ['--status-bad', '--status-bad-bg'],
  ['--status-warn', '--status-warn-bg'],
  ['--status-idle', '--status-idle-bg'],
];

describe.each([
  ['light', ':root'],
  ['dark', '.dark'],
])('%s theme text contrast', (_name, selector) => {
  const vars = block(selector);
  // `--status-bad-bg` etc. sit in the light block too; dark overrides what it needs.
  const merged = new Map([...block(':root'), ...vars]);
  it.each(pairs)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(contrast(merged, fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
