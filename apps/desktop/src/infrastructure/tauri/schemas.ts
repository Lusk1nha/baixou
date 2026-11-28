import { z } from 'zod';

import type {
  Alert,
  AppUpdate,
  FlightDetail,
  FlightWatch,
  AlertRule,
  Diagnostics,
  JudgeSetup,
  Settings,
  StoreHealth,
  TelegramSetup,
} from '@/domain';

// The wire format: what the Rust shell's commands return (apps/desktop/src-tauri/src/commands), validated at the
// boundary. Where it equals the domain type, `satisfies` keeps the two in step; where it differs, `mappers.ts`
// converts it.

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

/** `ItemSummary` (storage-sqlite queries): the domain summary without the icon category. */
export const itemSummary = z.object({
  id: z.string(),
  name: z.string(),
  host: z.string(),
  store: z.string(),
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
  offerCount: z.number(),
  hasImage: z.boolean(),
});
export type ItemSummaryWire = z.infer<typeof itemSummary>;

export const alertRule = z.discriminatedUnion('kind', [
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

/** `ItemDetail`. */
export const itemDetail = itemSummary.extend({
  createdAt: iso,
  history: z.array(z.object({ at: iso, price: money.nullable() })),
  checks: z.array(z.object({ at: iso, outcome })),
  rules: z.array(alertRule),
  offers: z.array(
    z.object({
      id: z.string(),
      store: z.string(),
      host: z.string(),
      url: z.string(),
      status: z.enum(['active', 'broken']),
      health,
      price: money.nullable(),
      lastSeenAt: iso.nullable(),
      best: z.boolean(),
      manual: z.boolean(),
      shipping: money.nullable(),
      history: z.array(z.object({ at: iso, price: money.nullable() })),
    }),
  ),
  candidates: z.array(
    z.object({
      id: z.string(),
      store: z.string(),
      url: z.string(),
      title: z.string(),
      price: money.nullable(),
      seller: z.string().nullable(),
      match: z.enum(['same', 'probable', 'different']),
      reasons: z.array(z.string()),
      opinion: z
        .object({ verdict: z.enum(['same', 'variant', 'different']), reason: z.string() })
        .nullable(),
      hostRecord: z.object({ accepted: z.number(), rejected: z.number() }),
    }),
  ),
  searchedAt: iso.nullable(),
});

/** `LinkPreviewDto`: the domain preview without the icon category. */
export const manualSearch = z.object({ host: z.string(), store: z.string() });

export const linkPreview = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    url: z.string(),
    host: z.string(),
    store: z.string(),
    name: z.string(),
    price: money,
    suggestedTarget: money,
  }),
  z.object({
    ok: z.literal(false),
    url: z.string(),
    reason: z.enum([
      'invalid_link',
      'unsupported',
      'blocked',
      'price_not_found',
      'gone',
      'out_of_stock',
      'network',
    ]),
  }),
]);
export type LinkPreviewWire = z.infer<typeof linkPreview>;

export const alert = z.object({
  id: z.string(),
  itemId: z.string(),
  itemName: z.string(),
  store: z.string(),
  kind: z.enum([
    'below_target',
    'drop_percent',
    'new_low',
    'back_in_stock',
    'item_broken',
    'verdict_low',
  ]),
  price: money.nullable(),
  previousPrice: money.nullable(),
  createdAt: iso,
  seen: z.boolean(),
  subject: z.enum(['item', 'flight']),
}) satisfies z.ZodType<Alert>;

export const storeHealth = z.object({
  host: z.string(),
  store: z.string(),
  items: z.number(),
  successRate: z.number(),
  rung: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  state: z.enum(['ok', 'blocked', 'paused']),
}) satisfies z.ZodType<StoreHealth>;

const fare = z.object({
  price: money,
  airline: z.string(),
  stops: z.number(),
  departs: z.string(),
  arrives: z.string(),
});

/** `FlightView` from `storage-sqlite`'s flights query. */
export const flight = z.object({
  id: z.string(),
  origin: z.string(),
  destination: z.string(),
  targetDate: z.string().nullable(),
  windowStart: z.string(),
  windowEnd: z.string(),
  tripDays: z.number().nullable(),
  departAfter: z.string().nullable(),
  passengers: z.number(),
  health,
  lastCheckedAt: iso.nullable(),
  verdict: z.enum(['low', 'normal', 'high']).nullable(),
  verdictAmount: money.nullable(),
  days: z.array(
    z.object({
      departDate: z.string(),
      returnDate: z.string().nullable(),
      outcome: z.enum(['read', 'not_found', 'blocked', 'network']),
      fare: fare.nullable(),
      options: z.array(fare),
    }),
  ),
  history: z.array(z.object({ at: iso, price: money.nullable() })),
}) satisfies z.ZodType<FlightWatch>;

export const flightDetail = flight.extend({
  checks: z.array(
    z.object({
      at: iso,
      verdict: z.enum(['low', 'normal', 'high']).nullable(),
      days: flight.shape.days,
    }),
  ),
  alerts: z.array(
    z.object({
      kind: z.enum(['new_low', 'verdict_low']),
      at: iso,
      price: money,
      previousPrice: money,
    }),
  ),
}) satisfies z.ZodType<FlightDetail>;

export const telegramSetup = z.object({
  bot: z.string().nullable(),
  chat: z.string().nullable(),
}) satisfies z.ZodType<TelegramSetup>;

export const judgeSetup = z.object({
  enabled: z.boolean(),
  endpoint: z.string().nullable(),
  model: z.string().nullable(),
  hasKey: z.boolean(),
}) satisfies z.ZodType<JudgeSetup>;

export const settings = z.object({
  checkIntervalHours: z.union([z.literal(3), z.literal(6), z.literal(12), z.literal(24)]),
  desktopNotifications: z.boolean(),
  telegram: telegramSetup,
  judge: judgeSetup,
  startWithSystem: z.boolean(),
  closeToTray: z.boolean(),
  quietHours: z.boolean(),
  productImages: z.boolean(),
  pelando: z.boolean(),
}) satisfies z.ZodType<Settings>;

export const diagnostics = z.object({
  online: z.boolean(),
  lastRunAt: iso.nullable(),
  nextRunAt: iso.nullable(),
  pendingAlerts: z.number(),
  databaseBytes: z.number(),
  imageCount: z.number(),
  imageBytes: z.number(),
}) satisfies z.ZodType<Diagnostics>;

export const appUpdate = z.object({
  current: z.string(),
  latest: z.string(),
  installable: z.boolean(),
}) satisfies z.ZodType<AppUpdate>;

/** Commands that return `()` in Rust. */
export const unit = z.null();
