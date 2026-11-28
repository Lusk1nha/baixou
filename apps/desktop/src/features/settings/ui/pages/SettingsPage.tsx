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
import { PageHeader } from '@/shared/ui/PageHeader';
import { formatBytes, formatRelative } from '@/shared/format/format';
import type { CheckInterval } from '@/domain';
import { strings } from '@/shared/i18n/strings';
import { ErrorState } from '@/shared/ui/states/ErrorState';
import { palettes, usePaletteStore, type Palette } from '@/shared/state/palette';
import { useThemeStore, type Theme } from '@/shared/state/theme';
import { cn } from '@/lib/utils';

import { DemoSettings } from '../components/DemoSettings';
import { DesktopTestButton } from '../components/DesktopTestButton';
import { JudgeSettings } from '../components/JudgeSettings';
import { SettingRow, SettingsSection } from '../components/SettingRow';
import { sectionId } from '../components/section-id';
import { StoresSettings } from '../components/StoresSettings';
import { TelegramSettings } from '../components/TelegramSettings';
import { useDiagnostics, useSettings, useUpdateSettings } from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';

const themeOptions: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: strings.theme.system, icon: Laptop },
  { value: 'light', label: strings.theme.light, icon: Sun },
  { value: 'dark', label: strings.theme.dark, icon: Moon },
];

const intervals: CheckInterval[] = [3, 6, 12, 24];
const intervalItems = intervals.map((h) => ({ value: String(h), label: s.checks.every(h) }));

function ThemePicker() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  return (
    <div
      role="radiogroup"
      aria-label={strings.theme.label}
      className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-muted p-1"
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

const swatch: Record<Palette, string> = {
  volt: 'bg-[var(--swatch-volt)]',
  ocean: 'bg-[var(--swatch-ocean)]',
  indigo: 'bg-[var(--swatch-indigo)]',
  aurora: 'bg-[var(--swatch-aurora)]',
};

function PalettePicker() {
  const palette = usePaletteStore((state) => state.palette);
  const setPalette = usePaletteStore((state) => state.setPalette);
  return (
    <div
      role="radiogroup"
      aria-label={s.appearance.palette}
      className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-muted p-1"
    >
      {palettes.map((name) => (
        <Button
          key={name}
          role="radio"
          aria-checked={palette === name}
          variant="ghost"
          className="h-8 gap-2 px-3 aria-checked:bg-card aria-checked:shadow-xs"
          onClick={() => setPalette(name)}
        >
          <span className={cn('size-3 rounded-full', swatch[name])} aria-hidden />
          {strings.palette[name]}
        </Button>
      ))}
    </div>
  );
}

/** Jump list of the sections, beside the content on wide windows. */
function SectionNav() {
  const titles = [
    s.appearance.title,
    s.checks.title,
    s.notifications.title,
    s.judge.title,
    s.system.title,
    s.stores.title,
    s.diagnostics.title,
  ];
  return (
    <nav aria-label={s.sectionsLabel} className="sticky top-0 hidden self-start lg:block">
      <ul className="space-y-0.5 text-sm">
        {titles.map((title) => (
          <li key={title}>
            <a
              href={`#${sectionId(title)}`}
              onClick={(event) => {
                event.preventDefault();
                document
                  .getElementById(sectionId(title))
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="block rounded-lg px-3 py-1.5 text-muted-foreground transition-colors outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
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
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <SectionNav />
        <div className="space-y-6">
          <SettingsSection title={s.appearance.title} description={s.appearance.body}>
            <SettingRow title={s.appearance.theme}>
              <ThemePicker />
            </SettingRow>
            <SettingRow title={s.appearance.palette}>
              <PalettePicker />
            </SettingRow>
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
                  <div className="flex items-center gap-3">
                    {settings.data.desktopNotifications ? <DesktopTestButton /> : null}
                    <Switch
                      id="desktop-notif"
                      checked={settings.data.desktopNotifications}
                      onCheckedChange={(checked) =>
                        update.mutate({ desktopNotifications: checked })
                      }
                    />
                  </div>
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
                <TelegramSettings setup={settings.data.telegram} />
              </SettingsSection>

              <SettingsSection title={s.judge.title} description={s.judge.body}>
                <JudgeSettings setup={settings.data.judge} />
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

          <DemoSettings />
        </div>
      </div>
    </>
  );
}
