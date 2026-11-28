import { describe, expect, it } from 'vitest';

import { guessCategory } from './category';

describe('guessCategory', () => {
  it.each([
    ['PlayStation®5 Slim Edição Digital', 'console'],
    ['Nintendo Switch OLED', 'console'],
    ['Samsung Galaxy S25 Ultra 256GB', 'phone'],
    ['Galaxy Buds3 Pro', 'headphones'],
    ['Soundbar Q600H', 'headphones'],
    ['MacBook Air 13', 'laptop'],
    ['Smart TV LG OLED 55"', 'tv'],
    ['Kindle Paperwhite', 'reader'],
    ['Cabo HDMI 2.0 5 metros', 'other'],
  ])('%s is %s', (name, category) => {
    expect(guessCategory(name)).toBe(category);
  });
});
