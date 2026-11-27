import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';

import { guessCategory, storeName } from '../stores';
import type {
  Alert,
  AlertRule,
  Diagnostics,
  Gateway,
  LinkPreview,
  Settings,
  StoreHealth,
  WatchItemDetail,
  WatchItemSummary,
} from '../types';

// The Rust shell's DTOs, validated at the boundary (docs/FRONTEND.md). The shell sends hosts; store names and
// icon categories are display concerns added here.

const money = z.number().int();
const iso = z.string();
const health = z.enum([
  'healthy',
  'stale',
  'blocked',
  'price_not_found',
  'gone',
  'out_of_stock',
  'paused',
]);
const outcome = z.enum([
  'read',
  'out_of_stock',
  'blocked',
  'price_not_found',
  'gone',
  'network',
  'suspicious',
]);

const summary = z.object({
  id: z.string(),
  name: z.string(),
  host: z.string(),
  url: z.string(),
  status: z.enum(['active', 'paused', 'broken', 'archived', 'bought']),
  health,
  price: money.nullable(),
  previousPrice: money.nullable(),
  weekAgoPrice: money.nullable(),
  lowestPrice: money.nullable(),
  target: money.nullable(),
  sparkline: z.array(money.nullable()),
  lastSeenAt: iso.nullable(),
  lastCheckedAt: iso.nullable(),
});

const rule = z.discriminatedUnion('kind', [
  z.object({
    id: z.string(),
    kind: z.literal('below_target'),
    enabled: z.boolean(),
    target: money,
  }),
  z.object({
    id: z.string(),
    kind: z.literal('drop_percent'),
    enabled: z.boolean(),
    percent: z.number(),
    windowDays: z.number(),
  }),
  z.object({ id: z.string(), kind: z.literal('new_low'), enabled: z.boolean() }),
  z.object({ id: z.string(), kind: z.literal('back_in_stock'), enabled: z.boolean() }),
]) satisfies z.ZodType<AlertRule>;

const detail = summary.extend({
  createdAt: iso,
  history: z.array(z.object({ at: iso, price: money.nullable() })),
  checks: z.array(z.object({ at: iso, outcome })),
  rules: z.array(rule),
});

const preview = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    url: z.string(),
    host: z.string(),
    name: z.string(),
    price: money,
    suggestedTarget: money,
  }),
  z.object({
    ok: z.literal(false),
    url: z.string(),
    reason: z.enum([
      'invalid_link',
      'blocked',
      'price_not_found',
      'gone',
      'out_of_stock',
      'network',
    ]),
  }),
]);

const alert = z.object({
  id: z.string(),
  itemId: z.string(),
  itemName: z.string(),
  host: z.string(),
  kind: z.enum(['below_target', 'drop_percent', 'new_low', 'back_in_stock', 'item_broken']),
  price: money.nullable(),
  previousPrice: money.nullable(),
  createdAt: iso,
  seen: z.boolean(),
});

const store = z.object({
  host: z.string(),
  items: z.number(),
  successRate: z.number(),
  rung: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  state: z.enum(['ok', 'blocked', 'paused']),
});

const settings = z.object({
  checkIntervalHours: z.union([z.literal(3), z.literal(6), z.literal(12), z.literal(24)]),
  desktopNotifications: z.boolean(),
  telegramConfigured: z.boolean(),
  startWithSystem: z.boolean(),
  closeToTray: z.boolean(),
  quietHours: z.boolean(),
}) satisfies z.ZodType<Settings>;

const diagnostics = z.object({
  online: z.boolean(),
  lastRunAt: iso.nullable(),
  nextRunAt: iso.nullable(),
  pendingAlerts: z.number(),
  databaseBytes: z.number(),
}) satisfies z.ZodType<Diagnostics>;

const nothing = z.null();

async function call<T>(
  schema: z.ZodType<T>,
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  return schema.parse(await invoke(command, args));
}

const toSummary = ({ host, ...row }: z.infer<typeof summary>): WatchItemSummary => ({
  ...row,
  host,
  store: storeName(host),
  category: guessCategory(row.name),
});

export function createTauriGateway(): Gateway {
  return {
    listItems: async () => (await call(z.array(summary), 'list_items')).map(toSummary),
    getItem: async (id): Promise<WatchItemDetail> => {
      const { createdAt, history, checks, rules, ...row } = await call(detail, 'get_item', { id });
      return { ...toSummary(row), createdAt, history, checks, rules };
    },
    previewLink: async (url): Promise<LinkPreview> => {
      const p = await call(preview, 'preview_link', { url });
      return p.ok ? { ...p, store: storeName(p.host), category: guessCategory(p.name) } : p;
    },
    addItem: async (input) => toSummary(await call(summary, 'add_item', { input })),
    checkNow: async (id) => toSummary(await call(summary, 'check_now', { id })),
    setPaused: async (id, paused) => void (await call(nothing, 'set_paused', { id, paused })),
    archiveItem: async (id) => void (await call(nothing, 'archive_item', { id })),
    markBought: async (id, pricePaid) =>
      void (await call(nothing, 'mark_bought', { id, pricePaid })),
    updateRules: async (id, rules) => void (await call(nothing, 'update_rules', { id, rules })),
    listAlerts: async (): Promise<Alert[]> =>
      (await call(z.array(alert), 'list_alerts')).map(({ host, ...a }) => ({
        ...a,
        store: storeName(host),
      })),
    markAlertsSeen: async () => void (await call(nothing, 'mark_alerts_seen')),
    listStores: async (): Promise<StoreHealth[]> =>
      (await call(z.array(store), 'list_stores')).map((s) => ({ ...s, store: storeName(s.host) })),
    retryStore: async (host) => void (await call(nothing, 'retry_store', { host })),
    pauseStore: async (host) => void (await call(nothing, 'pause_store', { host })),
    getSettings: () => call(settings, 'get_settings'),
    updateSettings: async (patch) => {
      const { telegramConfigured: _t, ...current } = await call(settings, 'get_settings');
      return call(settings, 'update_settings', { settings: { ...current, ...patch } });
    },
    saveTelegram: async (token, chatId) =>
      void (await call(nothing, 'save_telegram', { token, chatId })),
    sendTestNotification: async () => void (await call(nothing, 'send_test_notification')),
    getDiagnostics: () => call(diagnostics, 'get_diagnostics'),
  };
}
