// Local store with scripted pages, so the real engine and every health state can be tried without touching real
// stores (docs/SOURCES.md). Node's standard library only. Run `pnpm fake-store`, then paste a link from
// http://127.0.0.1:4545 into the app.
import { createServer } from 'node:http';

const PORT = Number(process.env.FAKE_STORE_PORT ?? 4545);
const ORIGIN = `http://127.0.0.1:${PORT}`;

/** Each product page walks through its prices, one per request, then repeats the last. */
const products = {
  console: {
    name: 'Console PlayStation 5 Slim Digital (loja de teste)',
    prices: [4999, 4799, 4799, 4299, 4199],
  },
  fone: {
    name: 'Fone Bluetooth com cancelamento de ruído (loja de teste)',
    prices: [899.9, 899.9, 749.9],
  },
  salto: { name: 'Notebook com salto de preço (loja de teste)', prices: [3500, 350, 350] },
};
const served = new Map();

const pages = {
  '/bloqueado': () => [403, page('Acesso negado', '')],
  '/captcha': () => [
    200,
    page('Amazon.com.br', '<form action="/errors/validateCaptcha">Continuar comprando</form>'),
  ],
  '/sem-preco': () => [
    200,
    page('Produto sem preço (loja de teste)', '<h1>Produto sem preço</h1>'),
  ],
  '/sem-estoque': () => [200, product('Cafeteira esgotada (loja de teste)', 399, 'OutOfStock')],
  '/sumiu': () => [404, page('Não encontrado', '')],
  '/fora-do-ar': () => [503, page('Manutenção', '')],
};

function page(title, body, head = '') {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title}</title>${head}</head><body>${body}</body></html>`;
}

function product(name, price, availability = 'InStock') {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    gtin13: '7891234567895',
    brand: { '@type': 'Brand', name: 'Teste' },
    offers: {
      '@type': 'Offer',
      price: price.toFixed(2),
      priceCurrency: 'BRL',
      availability: `https://schema.org/${availability}`,
    },
  };
  return page(
    name,
    `<h1>${name}</h1><p>R$ ${price}</p>`,
    `<script type="application/ld+json">${JSON.stringify(ld)}</script>`,
  );
}

function index() {
  const links = [
    ...Object.keys(products).map((slug) => [
      `/p/${slug}`,
      `${products[slug].name}: ${products[slug].prices.join(' → ')}`,
    ]),
    ['/sem-estoque', 'Sem estoque'],
    ['/sem-preco', 'Página sem preço'],
    ['/bloqueado', 'Loja bloqueia (403)'],
    ['/captcha', 'Página anti-robô (200)'],
    ['/sumiu', 'Link que sumiu (404)'],
    ['/redireciona', 'Redireciona para a home'],
    ['/fora-do-ar', 'Loja fora do ar (503)'],
  ];
  const items = links
    .map(([path, label]) => `<li><code>${ORIGIN}${path}</code> ${label}</li>`)
    .join('');
  return page(
    'Loja de teste do Baixou',
    `<h1>Loja de teste</h1><p>GET /reset recomeça os preços.</p><ul>${items}</ul>`,
  );
}

createServer((req, res) => {
  const path = new URL(req.url ?? '/', ORIGIN).pathname;
  let status = 200;
  let body;
  if (path === '/') {
    body = index();
  } else if (path === '/reset') {
    served.clear();
    body = page('Reset', 'Preços recomeçaram.');
  } else if (path === '/redireciona') {
    res.writeHead(302, { location: '/' }).end();
    return log(req, 302);
  } else if (path.startsWith('/p/') && products[path.slice(3)]) {
    const { name, prices } = products[path.slice(3)];
    const n = served.get(path) ?? 0;
    served.set(path, n + 1);
    body = product(name, prices[Math.min(n, prices.length - 1)]);
  } else if (pages[path]) {
    [status, body] = pages[path]();
  } else {
    [status, body] = [404, page('Não encontrado', '')];
  }
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' }).end(body);
  log(req, status);
}).listen(PORT, '127.0.0.1', () => console.log(`Loja de teste em ${ORIGIN}`));

function log(req, status) {
  console.log(`${new Date().toISOString().slice(11, 19)} ${status} ${req.url}`);
}
