import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { useSettings, useUpdateSettings } from '@/features/settings';
import { strings } from '@/shared/i18n/strings';
import { palettes, usePaletteStore } from '@/shared/state/palette';
import { useThemeStore, type Theme } from '@/shared/state/theme';

import { useIntroStore } from '../../application/intro-store';
import { welcomeStrings } from '../../strings';

const text = welcomeStrings.intro;
const card = 'rounded-2xl border bg-card p-4 shadow-sm';

export function NameStep({ onEnter }: { onEnter: () => void }) {
  const { name, setName } = useIntroStore();
  return (
    <Input
      autoFocus
      aria-label={text.name.label}
      placeholder={text.name.placeholder}
      maxLength={30}
      value={name}
      onChange={(e) => setName(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && onEnter()}
      className="h-12 rounded-xl text-center text-lg"
    />
  );
}

const themes: { value: Theme; icon: LucideIcon; label: string }[] = [
  { value: 'system', icon: Monitor, label: strings.theme.system },
  { value: 'light', icon: Sun, label: strings.theme.light },
  { value: 'dark', icon: Moon, label: strings.theme.dark },
];

export function LookStep() {
  const { theme, setTheme } = useThemeStore();
  const { palette, setPalette } = usePaletteStore();
  const option = (active: boolean) =>
    cn(
      'flex flex-1 flex-col items-center gap-2 rounded-xl border p-3 text-sm transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
      active ? 'border-primary bg-accent text-accent-foreground' : 'hover:bg-muted',
    );
  return (
    <div className={cn(card, 'space-y-5')}>
      <div role="radiogroup" aria-label={strings.theme.label} className="flex gap-2">
        {themes.map(({ value, icon: Icon, label }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            onClick={() => setTheme(value)}
            className={option(theme === value)}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label={strings.palette.label} className="flex gap-2">
        {palettes.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={palette === value}
            onClick={() => setPalette(value)}
            className={option(palette === value)}
          >
            <span
              data-swatch={value}
              className="size-5 rounded-full bg-[var(--brand-500)]"
              aria-hidden
            />
            {strings.palette[value]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SystemStep() {
  const settings = useSettings();
  const update = useUpdateSettings();
  return (
    <div className="space-y-3">
      <div className={cn(card, 'flex items-center justify-between gap-4')}>
        <label htmlFor="intro-autostart" className="min-w-0">
          <p className="font-medium">{text.system.start}</p>
          <p className="text-sm text-muted-foreground">{text.system.startHint}</p>
        </label>
        {settings.data ? (
          <Switch
            id="intro-autostart"
            checked={settings.data.startWithSystem}
            onCheckedChange={(checked) => update.mutate({ startWithSystem: checked })}
          />
        ) : (
          <Skeleton className="h-5 w-9 rounded-full" aria-label={text.system.loading} />
        )}
      </div>
      <p className="px-1 text-center text-sm text-muted-foreground">{text.system.notify}</p>
    </div>
  );
}
