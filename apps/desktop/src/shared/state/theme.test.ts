import { expect, it } from 'vitest';

import { isWebKitGtk } from './theme';

it('tells the Linux desktop webview from browsers', () => {
  // WebKitGTK as Tauri runs it on Linux: no view transition (it crashes the app there).
  expect(
    isWebKitGtk('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)'),
  ).toBe(true);
  expect(
    isWebKitGtk(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    ),
  ).toBe(false);
  expect(
    isWebKitGtk('Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0'),
  ).toBe(false);
  expect(
    isWebKitGtk(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
    ),
  ).toBe(false);
});
