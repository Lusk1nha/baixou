import { describe, expect, it } from 'vitest';

import { healthTone, needsAttention, type ItemHealth } from './health';

const all: ItemHealth[] = [
  'healthy',
  'stale',
  'blocked',
  'price_not_found',
  'gone',
  'out_of_stock',
  'paused',
];

describe('health', () => {
  it('only stale, blocked, price not found and gone need attention', () => {
    expect(all.filter(needsAttention)).toEqual(['stale', 'blocked', 'price_not_found', 'gone']);
  });

  it('is calm for what is expected and the owner chose', () => {
    expect(healthTone('healthy')).toBe('ok');
    expect(healthTone('out_of_stock')).toBe('idle');
    expect(healthTone('paused')).toBe('idle');
  });
});
