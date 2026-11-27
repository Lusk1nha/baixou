import { Laptop, Moon, Sun } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { PageHeader } from '@/shared/components/PageHeader';
import { strings } from '@/shared/i18n/strings';
import { useThemeStore, type Theme } from '@/stores/theme';

import { settingsStrings as s } from '../strings';

const themeOptions: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: strings.theme.system, icon: Laptop },
  { value: 'light', label: strings.theme.light, icon: Sun },
  { value: 'dark', label: strings.theme.dark, icon: Moon },
];

export function SettingsPage() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);

  return (
    <>
      <PageHeader title={s.title} description={s.description} />
      <section className="rounded-2xl border bg-card p-5 shadow-xs">
        <h2 className="font-medium">{s.appearanceTitle}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{s.appearanceBody}</p>
        <div
          role="radiogroup"
          aria-label={strings.theme.label}
          className="mt-4 inline-flex gap-1 rounded-xl bg-muted p-1"
        >
          {themeOptions.map(({ value, label, icon: Icon }) => (
            <Button
              key={value}
              role="radio"
              aria-checked={theme === value}
              variant={theme === value ? 'outline' : 'ghost'}
              className="h-8 gap-2 px-3 aria-checked:bg-card aria-checked:shadow-xs"
              onClick={() => setTheme(value)}
            >
              <Icon aria-hidden />
              {label}
            </Button>
          ))}
        </div>
      </section>
    </>
  );
}
