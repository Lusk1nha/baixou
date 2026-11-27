import { describe, expect, it } from 'vitest';

import { formatMoney, formatRelative } from './format';

describe('formatMoney', () => {
  it('formats centavos as BRL', () => {
    expect(formatMoney(337_990).replace(/\s/g, ' ')).toBe('R$ 3.379,90');
  });
});

describe('formatRelative', () => {
  const now = new Date('2026-11-27T12:00:00Z').getTime();

  it('says "agora" under a minute', () => {
    expect(formatRelative(new Date(now - 20_000).toISOString(), now)).toBe('agora');
  });

  it('uses hours and days', () => {
    expect(formatRelative(new Date(now - 2 * 3_600_000).toISOString(), now)).toBe('há 2 horas');
    expect(formatRelative(new Date(now - 86_400_000).toISOString(), now)).toBe('ontem');
  });
});
