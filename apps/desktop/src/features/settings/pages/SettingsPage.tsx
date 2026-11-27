import { Laptop, Moon, Sun } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { PageHeader } from '@/shared/components/PageHeader';
import { formatBytes, formatRelative } from '@/shared/format/format';
import {
  readScenario,
  saveScenario,
  scenarios,
  type Scenario,
} from '@/shared/gateway/fake/fake-gateway';
import type { CheckInterval } from '@/shared/gateway/types';
import { strings } from '@/shared/i18n/strings';
import { ErrorState } from '@/shared/states/ErrorState';
import { useThemeStore, type Theme } from '@/stores/theme';

import { SettingRow, SettingsSection } from '../components/SettingRow';
import { StoresSettings } from '../components/StoresSettings';
import { TelegramSettings } from '../components/TelegramSettings';
import { useDiagnostics, useSettings, useUpdateSettings } from '../queries/settings-queries';
import { settingsStrings as s } from '../strings';

const themeOptions: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: strings.theme.system, icon: Laptop },
  { value: 'light', label: strings.theme.light, icon: Sun },
  { value: 'dark', label: strings.theme.dark, icon: Moon },
];

const intervals: CheckInterval[] = [3, 6, 12, 24];
const intervalItems = intervals.map((h) => ({ value: String(h), label: s.checks.every(h) }));
const scenarioItems = scenarios.map((value) => ({ value, label: s.demo.scenarios[value] }));

function ThemePicker() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  return (
    <div
      role="radiogroup"
      aria-label={strings.theme.label}
      className="inline-flex gap-1 rounded-xl bg-muted p-1"
    >
      {themeOptions.map(({ value, label, icon: Icon }) => (
        <Button
          key={value}
          role="radio"
          aria-checked={theme === value}
          variant="ghost"
          className="h-8 gap-2 px-3 aria-checked:bg-card aria-checked:shadow-xs"
          onClick={() => setTheme(value)}
        >
          <Icon aria-hidden />
          {label}
        </Button>
      ))}
    </div>
  );
}

function Diagnostics() {
  const { data } = useDiagnostics();
  if (!data) return <Skeleton className="my-3 h-24" />;
  const rows: [string, string][] = [
    [s.diagnostics.connection, data.online ? s.diagnostics.online : s.diagnostics.offline],
    [s.diagnostics.lastRun, data.lastRunAt ? formatRelative(data.lastRunAt) : '—'],
    [s.diagnostics.nextRun, data.nextRunAt ? formatRelative(data.nextRunAt) : '—'],
    [s.diagnostics.pending, String(data.pendingAlerts)],
    [s.diagnostics.database, formatBytes(data.databaseBytes)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 py-3.5 text-sm sm:grid-cols-[auto_1fr]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SettingsPage() {
  const settings = useSettings();
  const update = useUpdateSettings();

  return (
    <>
      <PageHeader title={s.title} description={s.description} />
      <div className="space-y-6">
        <SettingsSection title={s.appearance.title} description={s.appearance.body}>
          <div className="py-3.5">
            <ThemePicker />
          </div>
        </SettingsSection>

        {settings.isPending ? (
          <Skeleton className="h-64 rounded-2xl" />
        ) : settings.isError ? (
          <div className="rounded-2xl border bg-card">
            <ErrorState onRetry={() => void settings.refetch()} />
          </div>
        ) : (
          <>
            <SettingsSection title={s.checks.title}>
              <SettingRow title={s.checks.interval} hint={s.checks.intervalHint}>
                <Select
                  items={intervalItems}
                  value={String(settings.data.checkIntervalHours)}
                  onValueChange={(value) => {
                    if (value)
                      update.mutate({ checkIntervalHours: Number(value) as CheckInterval });
                  }}
                >
                  <SelectTrigger className="w-44" aria-label={s.checks.interval}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {intervalItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </SettingRow>
            </SettingsSection>

            <SettingsSection title={s.notifications.title}>
              <SettingRow
                title={s.notifications.desktop}
                hint={s.notifications.desktopHint}
                htmlFor="desktop-notif"
              >
                <Switch
                  id="desktop-notif"
                  checked={settings.data.desktopNotifications}
                  onCheckedChange={(checked) => update.mutate({ desktopNotifications: checked })}
                />
              </SettingRow>
              <SettingRow
                title={s.notifications.quiet}
                hint={s.notifications.quietHint}
                htmlFor="quiet-hours"
              >
                <Switch
                  id="quiet-hours"
                  checked={settings.data.quietHours}
                  onCheckedChange={(checked) => update.mutate({ quietHours: checked })}
                />
              </SettingRow>
              <TelegramSettings configured={settings.data.telegramConfigured} />
            </SettingsSection>

            <SettingsSection title={s.system.title}>
              <SettingRow title={s.system.start} hint={s.system.startHint} htmlFor="autostart">
                <Switch
                  id="autostart"
                  checked={settings.data.startWithSystem}
                  onCheckedChange={(checked) => update.mutate({ startWithSystem: checked })}
                />
              </SettingRow>
              <SettingRow title={s.system.tray} hint={s.system.trayHint} htmlFor="close-tray">
                <Switch
                  id="close-tray"
                  checked={settings.data.closeToTray}
                  onCheckedChange={(checked) => update.mutate({ closeToTray: checked })}
                />
              </SettingRow>
            </SettingsSection>
          </>
        )}

        <StoresSettings />

        <SettingsSection title={s.diagnostics.title} description={s.diagnostics.body}>
          <Diagnostics />
        </SettingsSection>

        <SettingsSection title={s.demo.title} description={s.demo.body}>
          <SettingRow title={s.demo.scenario}>
            <Select
              items={scenarioItems}
              value={readScenario()}
              onValueChange={(value) => {
                if (!value) return;
                saveScenario(value as Scenario);
                window.location.assign('/');
              }}
            >
              <SelectTrigger className="w-52" aria-label={s.demo.scenario}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {scenarioItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
        </SettingsSection>
      </div>
    </>
  );
}
