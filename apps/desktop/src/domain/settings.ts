export type CheckInterval = 3 | 6 | 12 | 24;

/** Telegram setup: the bot once a token worked, the chat once someone wrote to it. The token never comes back. */
export type TelegramSetup = {
  bot: string | null;
  chat: string | null;
};

/** Where a local Ollama answers; the judge's suggested endpoint (D22). */
export const LOCAL_JUDGE_ENDPOINT = 'http://localhost:11434/v1';

/** The optional AI judge of probable matches (D16, D22). The key never comes back. */
export type JudgeSetup = {
  enabled: boolean;
  /** Kept when the judge is turned off, so turning it on again starts from it. */
  endpoint: string | null;
  model: string | null;
  hasKey: boolean;
};

export type Settings = {
  checkIntervalHours: CheckInterval;
  desktopNotifications: boolean;
  telegram: TelegramSetup;
  judge: JudgeSetup;
  startWithSystem: boolean;
  closeToTray: boolean;
  quietHours: boolean;
  /** Download the product pictures to show them in the list. */
  productImages: boolean;
  /** Search Pelando for the same product and offer its button on the item page. */
  pelando: boolean;
};

/** "Is it working?" without logs (docs/ARCHITECTURE.md, Observability). */
export type Diagnostics = {
  online: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  pendingAlerts: number;
  databaseBytes: number;
  /** Cached product pictures and the bytes they take (a part of the data). */
  imageCount: number;
  imageBytes: number;
};
