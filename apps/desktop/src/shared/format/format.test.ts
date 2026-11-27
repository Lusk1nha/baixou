import { describe, expect, it } from 'vitest';

import { formatMoney, formatRelative, parseMoney, priceChange } from './format';

describe('parseMoney', () => {
  it.each([
    ['3.299,90', 329_990],
    ['R$ 3.299,90', 329_990],
    ['3299', 329_900],
    ['3299.9', 329_990],
    ['1.500', 150_000],
    ['0,99', 99],
  ])('reads %s as %i centavos', (text, expected) => {
    expect(parseMoney(text)).toBe(expected);
  });

  it.each(['', 'abc', '0', '0,00'])('rejects %j', (text) => {
    expect(parseMoney(text)).toBeNull();
  });
});

describe('formatMoney', () => {
  it('formats centavos as BRL', () => {
    expect(formatMoney(337_990).replace(/\s/g, ' ')).toBe('R$ 3.379,90');
  });
});

describe('priceChange', () => {
  it('returns amount and ratio against the older price', () => {
    expect(priceChange(9_000, 10_000)).toEqual({ amount: -1_000, ratio: -0.1 });
  });

  it('is null when a price is missing', () => {
    expect(priceChange(null, 10_000)).toBeNull();
    expect(priceChange(10_000, null)).toBeNull();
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
