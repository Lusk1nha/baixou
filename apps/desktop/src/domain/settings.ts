export type CheckInterval = 3 | 6 | 12 | 24;

/** Telegram setup: the bot once a token worked, the chat once someone wrote to it. The token never comes back. */
export type TelegramSetup = {
  bot: string | null;
  chat: string | null;
};

export type Settings = {
  checkIntervalHours: CheckInterval;
  desktopNotifications: boolean;
  telegram: TelegramSetup;
  startWithSystem: boolean;
  closeToTray: boolean;
  quietHours: boolean;
};

/** "Is it working?" without logs (docs/ARCHITECTURE.md, Observability). */
export type Diagnostics = {
  online: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  pendingAlerts: number;
  databaseBytes: number;
};
