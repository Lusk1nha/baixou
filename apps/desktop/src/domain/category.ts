import type { Category } from './item';

/** Icon category from the product name, until product images are cached. */
export function guessCategory(name: string): Category {
  const n = name.toLowerCase();
  if (/playstation|xbox|switch|console/.test(n)) return 'console';
  if (/iphone|galaxy|celular|smartphone|motorola|xiaomi/.test(n)) return 'phone';
  if (/fone|headphone|airpods|buds|soundbar/.test(n)) return 'headphones';
  if (/notebook|macbook|laptop/.test(n)) return 'laptop';
  if (/\btv\b|televis|smart tv/.test(n)) return 'tv';
  if (/kindle/.test(n)) return 'reader';
  return 'other';
}
