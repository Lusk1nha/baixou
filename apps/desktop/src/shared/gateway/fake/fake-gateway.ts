import type {
  Alert,
  Category,
  Diagnostics,
  Gateway,
  LinkPreview,
  Settings,
  StoreHealth,
  WatchItemDetail,
  WatchItemSummary,
} from '../types';
import { HOUR, iso, random, seedAlerts, seedItems, storePrice, summarise } from './seed';

/** Forces a whole-app state so every screen can be designed and checked (docs/FRONTEND.md). */
export const scenarios = ['demo', 'healthy', 'empty', 'offline', 'error', 'slow'] as const;
export type Scenario = (typeof scenarios)[number];

const SCENARIO_KEY = 'baixou-fake-scenario';

export function readScenario(): Scenario {
  const fromUrl = new URLSearchParams(window.location.search).get('scenario');
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(SCENARIO_KEY);
  } catch {
    // storage may be unavailable; the demo scenario is a fine default
  }
  const value = fromUrl ?? stored;
  return scenarios.find((s) => s === value) ?? 'demo';
}

export function saveScenario(scenario: Scenario) {
  try {
    localStorage.setItem(SCENARIO_KEY, scenario);
  } catch {
    // ignore: the scenario only lasts for this page load
  }
}

const stores: Record<string, { name: string; category: Category }> = {
  'kabum.com.br': { name: 'Kabum', category: 'other' },
  'amazon.com.br': { name: 'Amazon', category: 'other' },
  'mercadolivre.com.br': { name: 'Mercado Livre', category: 'other' },
  'magazineluiza.com.br': { name: 'Magazine Luiza', category: 'other' },
  'casasbahia.com.br': { name: 'Casas Bahia', category: 'other' },
};

function guessCategory(name: string): Category {
  const n = name.toLowerCase();
  if (/playstation|xbox|switch|console/.test(n)) return 'console';
  if (/iphone|galaxy|celular|smartphone|motorola|xiaomi/.test(n)) return 'phone';
  if (/fone|headphone|airpods|buds/.test(n)) return 'headphones';
  if (/notebook|macbook|laptop/.test(n)) return 'laptop';
  if (/tv|televis/.test(n)) return 'tv';
  if (/kindle/.test(n)) return 'reader';
  return 'other';
}

function nameFromUrl(url: URL): string {
  const slug = url.pathname
    .split('/')
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)[0];
  if (!slug) return 'Produto sem nome';
  const words = decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1, 60);
}

const toSummary = ({
  history: _h,
  checks: _c,
  rules: _r,
  createdAt: _a,
  ...summary
}: WatchItemDetail) => summary satisfies WatchItemSummary;

export function createFakeGateway(scenario: Scenario): Gateway {
  const now = Date.now();
  const rand = random(7);
  let items: WatchItemDetail[] = scenario === 'empty' ? [] : seedItems(now);
  let alerts: Alert[] = scenario === 'empty' ? [] : seedAlerts(items, now);
  if (scenario === 'healthy') {
    items = items.map((i) =>
      i.health === 'healthy' ? i : { ...i, health: 'healthy', status: 'active' },
    );
    alerts = alerts.filter((a) => a.kind !== 'item_broken');
  }
  const pausedStores = new Set<string>();
  let settings: Settings = {
    checkIntervalHours: 6,
    desktopNotifications: true,
    telegramConfigured: false,
    startWithSystem: true,
    closeToTray: true,
    quietHours: true,
  };

  const latency = scenario === 'slow' ? 2500 : 250;
  const wait = <T>(value: T): Promise<T> =>
    new Promise((resolve, reject) => {
      setTimeout(
        () =>
          scenario === 'error'
            ? reject(new Error('fake.unavailable'))
            : resolve(structuredClone(value)),
        latency + rand() * 200,
      );
    });

  const find = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) throw new Error('item.not_found');
    return item;
  };
  const replace = (next: WatchItemDetail) => {
    items = items.map((i) => (i.id === next.id ? next : i));
    return next;
  };

  return {
    listItems: () =>
      wait(items.filter((i) => i.status !== 'archived' && i.status !== 'bought').map(toSummary)),

    getItem: (id) => wait(find(id)),

    previewLink: async (raw) => {
      let url: URL;
      try {
        url = new URL(raw.trim());
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('scheme');
      } catch {
        return wait<LinkPreview>({ ok: false, url: raw, reason: 'invalid_link' });
      }
      const host = url.hostname.replace(/^www\./, '');
      if (host.includes('mercadolivre'))
        return wait<LinkPreview>({ ok: false, url: raw, reason: 'blocked' });
      if (raw.includes('sem-preco')) {
        return wait<LinkPreview>({ ok: false, url: raw, reason: 'price_not_found' });
      }
      const name = nameFromUrl(url);
      const price = storePrice(199 + rand() * 4800);
      return wait<LinkPreview>({
        ok: true,
        url: url.toString(),
        name,
        store: stores[host]?.name ?? host,
        host,
        category: guessCategory(name),
        price,
        suggestedTarget: storePrice((price * 0.9) / 100),
      });
    },

    addItem: async (input) => {
      const url = new URL(input.url);
      const host = url.hostname.replace(/^www\./, '');
      const at = iso(Date.now());
      const price = storePrice(199 + rand() * 4800);
      const item = summarise({
        id: `item-${Date.now()}`,
        name: input.name,
        store: stores[host]?.name ?? host,
        host,
        url: input.url,
        category: guessCategory(input.name),
        status: 'active',
        health: 'healthy',
        createdAt: at,
        history: [{ at, price }],
        checks: [{ at, outcome: 'read' }],
        rules: [
          ...(input.target === null
            ? []
            : [
                {
                  id: `t-${at}`,
                  kind: 'below_target' as const,
                  enabled: true,
                  target: input.target,
                },
              ]),
          { id: `l-${at}`, kind: 'new_low', enabled: true },
        ],
      });
      items = [item, ...items];
      return wait(toSummary(item));
    },

    checkNow: async (id) => {
      const item = find(id);
      const at = iso(Date.now());
      if (item.health !== 'healthy' && item.health !== 'stale') {
        const outcome = item.health === 'paused' ? 'read' : (item.checks.at(-1)?.outcome ?? 'read');
        const checks = [...item.checks.slice(1), { at, outcome }];
        return wait(toSummary(replace({ ...item, checks, lastCheckedAt: at })));
      }
      const drift = Math.round((rand() - 0.6) * 0.03 * (item.price ?? 0));
      const price = storePrice(((item.price ?? 0) + drift) / 100);
      const next = summarise({
        ...item,
        health: 'healthy',
        history: [...item.history, { at, price }],
        checks: [...item.checks.slice(1), { at, outcome: 'read' }],
      });
      return wait(toSummary(replace(next)));
    },

    setPaused: async (id, paused) => {
      const item = find(id);
      replace({
        ...item,
        status: paused ? 'paused' : 'active',
        health: paused ? 'paused' : item.price === null ? 'stale' : 'healthy',
      });
      return wait(undefined);
    },

    archiveItem: async (id) => {
      replace({ ...find(id), status: 'archived' });
      return wait(undefined);
    },

    markBought: async (id) => {
      replace({ ...find(id), status: 'bought' });
      return wait(undefined);
    },

    updateRules: async (id, rules) => {
      replace(summarise({ ...find(id), rules }));
      return wait(undefined);
    },

    listAlerts: () => wait(alerts.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))),

    markAlertsSeen: async () => {
      alerts = alerts.map((a) => ({ ...a, seen: true }));
      return wait(undefined);
    },

    listStores: async () => {
      const byHost = new Map<string, WatchItemDetail[]>();
      for (const item of items) byHost.set(item.host, [...(byHost.get(item.host) ?? []), item]);
      const result: StoreHealth[] = [...byHost].map(([host, list]) => {
        const checks = list.flatMap((i) => i.checks).filter((c) => c.outcome !== 'missed');
        const good = checks.filter((c) => c.outcome === 'read' || c.outcome === 'out_of_stock');
        const blocked = list.some((i) => i.health === 'blocked');
        return {
          host,
          store: list[0]?.store ?? host,
          items: list.length,
          successRate: checks.length ? good.length / checks.length : 1,
          rung: blocked ? 2 : 1,
          state: pausedStores.has(host) ? 'paused' : blocked ? 'blocked' : 'ok',
        };
      });
      return wait(result.toSorted((a, b) => a.store.localeCompare(b.store)));
    },

    retryStore: async () => wait(undefined),

    pauseStore: async (host) => {
      pausedStores.add(host);
      return wait(undefined);
    },

    getSettings: () => wait(settings),

    updateSettings: async (patch) => {
      settings = { ...settings, ...patch };
      return wait(settings);
    },

    saveTelegram: async () => {
      settings = { ...settings, telegramConfigured: true };
      return wait(undefined);
    },

    sendTestNotification: () => wait(undefined),

    getDiagnostics: () =>
      wait<Diagnostics>({
        online: scenario !== 'offline',
        lastRunAt: iso(now - 2 * HOUR),
        nextRunAt: iso(now + 4 * HOUR),
        pendingAlerts: 0,
        databaseBytes: 1_830_000 + items.length * 48_000,
      }),
  };
}
