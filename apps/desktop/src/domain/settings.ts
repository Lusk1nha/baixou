export type CheckInterval = 3 | 6 | 12 | 24;

export type Settings = {
  checkIntervalHours: CheckInterval;
  desktopNotifications: boolean;
  telegramConfigured: boolean;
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
