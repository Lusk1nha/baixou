import type { Category } from './types';

const names: Record<string, string> = {
  'kabum.com.br': 'Kabum',
  'amazon.com.br': 'Amazon',
  'mercadolivre.com.br': 'Mercado Livre',
  'produto.mercadolivre.com.br': 'Mercado Livre',
  'magazineluiza.com.br': 'Magazine Luiza',
  'casasbahia.com.br': 'Casas Bahia',
  'shop.samsung.com': 'Samsung',
  'pichau.com.br': 'Pichau',
  'terabyteshop.com.br': 'Terabyte',
};

/** Display name of a store host; the host itself when unknown. */
export function storeName(host: string): string {
  return names[host] ?? host;
}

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
