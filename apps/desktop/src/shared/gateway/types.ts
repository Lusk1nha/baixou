// Contract between the UI and the backend. Both the Tauri gateway and the fake one return exactly these shapes.

/** Integer minor units (centavos). Never floats. */
export type Money = number;

export type ItemStatus = 'active' | 'paused' | 'broken' | 'archived' | 'bought';

export type CheckOutcome =
  'read' | 'out_of_stock' | 'blocked' | 'price_not_found' | 'gone' | 'network' | 'suspicious';

/** Derived by the backend from status and recent checks (docs/SOURCES.md). */
export type ItemHealth =
  'healthy' | 'stale' | 'blocked' | 'price_not_found' | 'gone' | 'out_of_stock' | 'paused';

export type Category = 'console' | 'phone' | 'headphones' | 'laptop' | 'tv' | 'reader' | 'other';

export type AlertRule =
  | { id: string; kind: 'below_target'; enabled: boolean; target: Money }
  | { id: string; kind: 'drop_percent'; enabled: boolean; percent: number; windowDays: number }
  | { id: string; kind: 'new_low'; enabled: boolean }
  | { id: string; kind: 'back_in_stock'; enabled: boolean };

export type AlertRuleKind = AlertRule['kind'];

export type WatchItemSummary = {
  id: string;
  name: string;
  store: string;
  host: string;
  url: string;
  category: Category;
  status: ItemStatus;
  health: ItemHealth;
  /** Last good price read. */
  price: Money | null;
  /** The good price before the last one, for "change since last check". */
  previousPrice: Money | null;
  /** Price 7 days ago, for "change this week". */
  weekAgoPrice: Money | null;
  lowestPrice: Money | null;
  /** Target of the enabled below_target rule, if any. */
  target: Money | null;
  /** One point per day for the last 30 days; null where the price was not seen. */
  sparkline: (Money | null)[];
  lastSeenAt: string | null;
  lastCheckedAt: string | null;
};

export type PricePoint = { at: string; price: Money | null };

/** One slot in the health strip: a check, or a slot where the computer was off. */
export type CheckEntry = { at: string; outcome: CheckOutcome | 'missed' };

export type WatchItemDetail = WatchItemSummary & {
  createdAt: string;
  history: PricePoint[];
  checks: CheckEntry[];
  rules: AlertRule[];
};

export type LinkPreview =
  | {
      ok: true;
      url: string;
      name: string;
      store: string;
      host: string;
      category: Category;
      price: Money;
      suggestedTarget: Money;
    }
  | {
      ok: false;
      url: string;
      reason: 'invalid_link' | 'blocked' | 'price_not_found' | 'gone' | 'out_of_stock' | 'network';
    };

export type AddItemInput = { url: string; name: string; target: Money | null };

export type AlertKind =
  'below_target' | 'drop_percent' | 'new_low' | 'back_in_stock' | 'item_broken';

export type Alert = {
  id: string;
  itemId: string;
  itemName: string;
  store: string;
  kind: AlertKind;
  price: Money | null;
  previousPrice: Money | null;
  createdAt: string;
  seen: boolean;
};

export type StoreHealth = {
  host: string;
  store: string;
  items: number;
  /** 0..1 over the last 7 days. */
  successRate: number;
  /** Fetch ladder rung in use (docs/SOURCES.md). */
  rung: 1 | 2 | 3 | 4;
  state: 'ok' | 'blocked' | 'paused';
};

export type CheckInterval = 3 | 6 | 12 | 24;

export type Settings = {
  checkIntervalHours: CheckInterval;
  desktopNotifications: boolean;
  telegramConfigured: boolean;
  startWithSystem: boolean;
  closeToTray: boolean;
  quietHours: boolean;
};

export type Diagnostics = {
  online: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  pendingAlerts: number;
  databaseBytes: number;
};

export type Gateway = {
  listItems(): Promise<WatchItemSummary[]>;
  getItem(id: string): Promise<WatchItemDetail>;
  previewLink(url: string): Promise<LinkPreview>;
  addItem(input: AddItemInput): Promise<WatchItemSummary>;
  checkNow(id: string): Promise<WatchItemSummary>;
  setPaused(id: string, paused: boolean): Promise<void>;
  archiveItem(id: string): Promise<void>;
  markBought(id: string, pricePaid: Money): Promise<void>;
  updateRules(id: string, rules: AlertRule[]): Promise<void>;
  listAlerts(): Promise<Alert[]>;
  markAlertsSeen(): Promise<void>;
  listStores(): Promise<StoreHealth[]>;
  retryStore(host: string): Promise<void>;
  pauseStore(host: string): Promise<void>;
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
  saveTelegram(token: string, chatId: string): Promise<void>;
  sendTestNotification(): Promise<void>;
  getDiagnostics(): Promise<Diagnostics>;
};
