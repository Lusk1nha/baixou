// Store names for the fake data; the real backend names stores from its registry (crates/source-store).
const names: Record<string, string> = {
  'kabum.com.br': 'Kabum',
  'amazon.com.br': 'Amazon',
  'mercadolivre.com.br': 'Mercado Livre',
  'magazineluiza.com.br': 'Magazine Luiza',
  'casasbahia.com.br': 'Casas Bahia',
  'shop.samsung.com': 'Samsung',
};

export const storeName = (host: string): string => names[host] ?? host;
