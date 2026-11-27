import { describe, expect, it } from 'vitest';

import { parseMoney, priceChange } from './money';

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

describe('priceChange', () => {
  it('returns amount and ratio against the older price', () => {
    expect(priceChange(9_000, 10_000)).toEqual({ amount: -1_000, ratio: -0.1 });
  });

  it('is null when a price is missing', () => {
    expect(priceChange(null, 10_000)).toBeNull();
    expect(priceChange(10_000, null)).toBeNull();
  });
});
