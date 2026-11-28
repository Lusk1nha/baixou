import {
  Activity,
  Bell,
  Clock,
  Flame,
  Laptop,
  Moon,
  Palette as PaletteIcon,
  Power,
  Sparkles,
  Store,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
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
import { BackupSetting } from '../components/BackupSetting';
import { ImagesSetting } from '../components/ImagesSetting';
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

const pickerClass = 'rounded-xl bg-muted p-1';
const itemClass = 'h-8 gap-2 rounded-lg px-3 aria-pressed:bg-card aria-pressed:shadow-xs';

function ThemePicker() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  return (
    <ToggleGroup
      aria-label={strings.theme.label}
      className={pickerClass}
      spacing={1}
      value={[theme]}
      onValueChange={(next) => next[0] && setTheme(next[0] as Theme)}
    >
      {themeOptions.map(({ value, label, icon: Icon }) => (
        <ToggleGroupItem key={value} value={value} className={itemClass}>
          <Icon aria-hidden />
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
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
    <ToggleGroup
      aria-label={s.appearance.palette}
      className={cn(pickerClass, 'flex-wrap')}
      spacing={1}
      value={[palette]}
      onValueChange={(next) => next[0] && setPalette(next[0] as Palette)}
    >
      {palettes.map((name) => (
        <ToggleGroupItem key={name} value={name} className={itemClass}>
          <span className={cn('size-3 rounded-full', swatch[name])} aria-hidden />
          {strings.palette[name]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

const sections: { title: string; icon: LucideIcon }[] = [
  { title: s.appearance.title, icon: PaletteIcon },
  { title: s.checks.title, icon: Clock },
  { title: s.notifications.title, icon: Bell },
  { title: s.pelando.title, icon: Flame },
  { title: s.judge.title, icon: Sparkles },
  { title: s.system.title, icon: Power },
  { title: s.stores.title, icon: Store },
  { title: s.diagnostics.title, icon: Activity },
];

/** The section being read: the last one whose top has passed the upper part of the window. */
function useActiveSection() {
  const [active, setActive] = useState(sections[0]?.title);
  useEffect(() => {
    const onScroll = () => {
      const line = window.innerHeight * 0.3;
      let current = sections[0]?.title;
      for (const { title } of sections) {
        const el = document.getElementById(sectionId(title));
        if (el && el.getBoundingClientRect().top <= line) current = title;
      }
      setActive(current);
    };
    // The page scrolls inside its own container, so listen on every scroll in the capture phase.
    document.addEventListener('scroll', onScroll, true);
    onScroll();
    return () => document.removeEventListener('scroll', onScroll, true);
  }, []);
  return active;
}

function jump(title: string) {
  document.getElementById(sectionId(title))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Jump list: beside the content on wide windows, a row of chips on top of it on narrow ones. */
function SectionNav() {
  const active = useActiveSection();
  return (
    <nav aria-label={s.sectionsLabel}>
      <ul className="sticky top-0 z-10 -mx-4 flex [scrollbar-width:none] gap-1.5 overflow-x-auto bg-background/90 px-4 py-2 backdrop-blur lg:hidden [&::-webkit-scrollbar]:hidden">
        {sections.map(({ title, icon: Icon }) => (
          <li key={title} className="shrink-0">
            <button
              type="button"
              aria-current={active === title}
              onClick={() => jump(title)}
              className="flex h-10 items-center gap-2 rounded-full border px-4 text-sm text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=true]:border-transparent aria-[current=true]:bg-foreground aria-[current=true]:text-background"
            >
              <Icon className="size-4" aria-hidden />
              {title}
            </button>
          </li>
        ))}
      </ul>
      <ul className="sticky top-6 hidden space-y-0.5 text-sm lg:block">
        {sections.map(({ title, icon: Icon }) => (
          <li key={title}>
            <button
              type="button"
              aria-current={active === title}
              onClick={() => jump(title)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-muted-foreground transition-colors outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=true]:bg-muted aria-[current=true]:font-medium aria-[current=true]:text-foreground"
            >
              <Icon className="size-4" aria-hidden />
              {title}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Diagnostics() {
  const { data, isError, refetch } = useDiagnostics();
  if (isError) return <ErrorState onRetry={() => void refetch()} />;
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
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-10">
        <SectionNav />
        <div className="space-y-6">
          <SettingsSection
            title={s.appearance.title}
            description={s.appearance.body}
            icon={PaletteIcon}
          >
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
              <SettingsSection title={s.checks.title} description={s.checks.body} icon={Clock}>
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

              <SettingsSection
                title={s.notifications.title}
                description={s.notifications.body}
                icon={Bell}
              >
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

              <SettingsSection title={s.pelando.title} description={s.pelando.body} icon={Flame}>
                <SettingRow title={s.pelando.switch} hint={s.pelando.switchHint} htmlFor="pelando">
                  <Switch
                    id="pelando"
                    checked={settings.data.pelando}
                    onCheckedChange={(checked) => update.mutate({ pelando: checked })}
                  />
                </SettingRow>
              </SettingsSection>

              <SettingsSection title={s.judge.title} description={s.judge.body} icon={Sparkles}>
                <JudgeSettings setup={settings.data.judge} />
              </SettingsSection>

              <SettingsSection title={s.system.title} description={s.system.body} icon={Power}>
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
                <ImagesSetting enabled={settings.data.productImages} />
                <BackupSetting />
              </SettingsSection>
            </>
          )}

          <StoresSettings />

          <SettingsSection
            title={s.diagnostics.title}
            description={s.diagnostics.body}
            icon={Activity}
          >
            <Diagnostics />
          </SettingsSection>

          <DemoSettings />
        </div>
      </div>
    </>
  );
}
