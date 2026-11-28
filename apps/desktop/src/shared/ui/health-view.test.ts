import { describe, expect, it } from 'vitest';

import type { ItemHealth } from '@/domain';
import { strings } from '@/shared/i18n/strings';

import { healthView } from './health-view';

const all = Object.keys(strings.health) as ItemHealth[];

describe('healthView', () => {
  it('has words, a tone and an icon for every health state', () => {
    for (const health of all) {
      const view = healthView(health);
      expect(view.label).not.toBe('');
      expect(view.hint).not.toBe('');
      expect(view.icon).toBeTruthy();
    }
  });

  it('leaks no technical term in the labels', () => {
    for (const health of all) {
      expect(healthView(health).label).not.toMatch(/blocked|stale|price_not_found|gone|paused/i);
    }
  });
});
