import { expect, it } from 'vitest';

// An endless animation on a screen that stays open repaints every frame for as long as it is open: on the owner's
// Linux desktop the Alerts page burned ~30% CPU while idle. Attention cues repeat a few times and stop. Only screens
// that are gone in a moment may loop: the welcome flow and the add box while it reads a link.
const files = import.meta.glob('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true });
const mayLoop = ['/src/features/welcome/', '/src/features/watchlist/ui/components/AddItemBar.tsx'];

it('no screen that stays open animates forever', () => {
  const endless = Object.entries(files)
    .filter(([path]) => !path.endsWith('.test.tsx') && !mayLoop.some((p) => path.startsWith(p)))
    .flatMap(([path, source]) =>
      String(source)
        .split('\n')
        .filter(
          (line) =>
            /repeat:\s*Infinity/.test(line) ||
            (/animate-ping/.test(line) && !/animation-iteration-count/.test(line)),
        )
        .map((line) => `${path}: ${line.trim()}`),
    );
  expect(endless).toEqual([]);
});
