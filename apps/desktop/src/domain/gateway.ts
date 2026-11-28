import type { Alert } from './alert';
import type { AddFlightInput, FlightDetail, FlightWatch } from './flight';
import type { ManualSearch, WatchItemDetail, WatchItemSummary } from './item';
import type { AddItemInput, LinkPreview } from './link';
import type { Money } from './money';
import type { AlertRule } from './rules';
import type { Diagnostics, JudgeSetup, Settings, TelegramSetup } from './settings';
import type { StoreHealth } from './store';
import type { AppUpdate } from './update';

/** Whole-app states the demo data can force, so every screen can be designed and checked (docs/FRONTEND.md). */
export const demoScenarios = ['demo', 'healthy', 'empty', 'offline', 'error', 'slow'] as const;
export type DemoScenario = (typeof demoScenarios)[number];

export type NotificationChannel = 'desktop' | 'telegram';

/** Present only on the fake gateway: switching scenarios reloads the app. */
export type DemoControls = {
  current: DemoScenario;
  select(scenario: DemoScenario): void;
};

/**
 * The port: everything the UI needs from the backend. Adapters in `infrastructure/` implement it (Tauri, fake);
 * only `application/` layers call it.
 */
export type Gateway = {
  listItems(): Promise<WatchItemSummary[]>;
  getItem(id: string): Promise<WatchItemDetail>;
  previewLink(url: string): Promise<LinkPreview>;
  addItem(input: AddItemInput): Promise<WatchItemSummary>;
  checkNow(id: string): Promise<WatchItemSummary>;
  /**
   * Reads another store's link and adds it to the item (nothing is saved without a price). With `price` typed by
   * the person nothing is read: the store is kept by the prices they type.
   */
  addOffer(itemId: string, url: string, price?: Money): Promise<WatchItemDetail>;
  /** Stops checking one store of the item; its history stays. */
  dropOffer(itemId: string, offerId: string): Promise<WatchItemDetail>;
  /** Records a price the person typed for one store (one the app cannot read, or read wrong). */
  setOfferPrice(itemId: string, offerId: string, price: Money): Promise<WatchItemDetail>;
  /** Keeps the shipping the person typed for a store (`null` clears it, 0 is free). */
  setOfferShipping(
    itemId: string,
    offerId: string,
    shipping: Money | null,
  ): Promise<WatchItemDetail>;
  /** Stores the app cannot search itself (they block it) that the item is not in yet. */
  manualSearches(itemId: string): Promise<ManualSearch[]>;
  /** Opens one of them in the browser, searching for the item. */
  openManualSearch(itemId: string, host: string): Promise<void>;
  /** Searches the stores the item is not in yet; results come back as candidates to review. */
  findOffers(itemId: string): Promise<WatchItemDetail>;
  /** Watches a found candidate (its page is read first). */
  acceptCandidate(itemId: string, candidateId: string): Promise<WatchItemDetail>;
  /** Discards a candidate; that link is never suggested again. */
  rejectCandidate(itemId: string, candidateId: string): Promise<WatchItemDetail>;
  setPaused(id: string, paused: boolean): Promise<void>;
  archiveItem(id: string): Promise<void>;
  markBought(id: string, pricePaid: Money): Promise<void>;
  updateRules(id: string, rules: AlertRule[]): Promise<void>;
  /** Watched flights, soonest window first. */
  listFlights(): Promise<FlightWatch[]>;
  /** One watch with every check and its alerts (the flight page). */
  getFlight(id: string): Promise<FlightDetail>;
  /** Searches every date of the window once, then keeps checking it. */
  addFlight(input: AddFlightInput): Promise<FlightWatch>;
  /** Stops watching a flight; its history stays. */
  archiveFlight(id: string): Promise<void>;
  listAlerts(): Promise<Alert[]>;
  markAlertsSeen(): Promise<void>;
  listStores(): Promise<StoreHealth[]>;
  retryStore(host: string): Promise<void>;
  pauseStore(host: string): Promise<void>;
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
  /** Setup step 1: checks the bot token with Telegram and keeps it. */
  connectTelegram(token: string): Promise<TelegramSetup>;
  /** Setup step 2: finds the chat that wrote to the bot and greets it. */
  findTelegramChat(): Promise<TelegramSetup>;
  disconnectTelegram(): Promise<TelegramSetup>;
  /** AI judge setup step 1: the endpoint answers with its chat models (no key for a local Ollama). */
  listJudgeModels(endpoint: string, key: string): Promise<string[]>;
  /** AI judge setup step 2: turns the judge on with the chosen model. */
  enableJudge(endpoint: string, model: string, key: string): Promise<JudgeSetup>;
  /** Turns the judge off and forgets the key. */
  disableJudge(): Promise<JudgeSetup>;
  /** Sends a sample alert through one channel. */
  sendTestNotification(channel: NotificationChannel): Promise<void>;
  getDiagnostics(): Promise<Diagnostics>;
  /** Writes a backup file (without the Telegram token and the AI key) and returns where it went. */
  exportBackup(): Promise<string>;
  /** Writes every price reading to a spreadsheet file (CSV) and returns where it went. */
  exportHistoryCsv(): Promise<string>;
  /** Opens the system file picker for a backup; resolves to the chosen path, or null if cancelled. */
  pickBackupFile(label: string): Promise<string | null>;
  /** Empties everything (data, settings, secrets); a copy of the data without the secrets stays next to the database. */
  resetApp(): Promise<void>;
  /** Starts the app again. */
  restartApp(): Promise<void>;
  /** Replaces everything with the backup file at `path`. */
  importBackup(path: string): Promise<void>;
  /** Empties the product picture cache. */
  clearImageCache(): Promise<void>;
  /** The cached picture of an item as a URL an `<img>` can load, or `null` (only for items with `hasImage`). */
  loadImage(itemId: string): Promise<string | null>;
  /** A release newer than the running app (GitHub, asked at most once a day); rejects when unreachable. */
  checkUpdate(): Promise<AppUpdate | null>;
  /** Opens the releases page in the default browser. */
  openUpdatePage(): Promise<void>;
  /**
   * Downloads, verifies and installs the newest version, then restarts the app (so the promise only settles on
   * failure). `onProgress` gets the percent downloaded, or null while the size is unknown.
   */
  installUpdate(onProgress: (percent: number | null) => void): Promise<void>;
  /** Opens the author's portfolio in the default browser. */
  openAuthorPage(): Promise<void>;
  /** Opens a store page in the default browser (only links the backend knows, in the desktop app). */
  openPage(url: string): Promise<void>;
  /** Calls `onChange` whenever the backend changed something on its own (a scheduled check, an alert). */
  subscribe(onChange: () => void): () => void;
  /** Calls `go` with an app path (`/item/<id>`) when the backend asks to open a page, after a click on a notification. */
  onNavigate(go: (path: string) => void): () => void;
  /** Demo data controls; `null` on the real backend. */
  demo: DemoControls | null;
};
