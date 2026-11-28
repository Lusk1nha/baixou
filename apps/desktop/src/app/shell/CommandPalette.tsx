import { useNavigate } from '@tanstack/react-router';
import {
  Bell,
  CornerDownLeft,
  Laptop,
  List,
  Moon,
  Plane,
  Plus,
  SearchX,
  Settings,
  Sun,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { priceChange } from '@/domain';
import { useUnseenAlertCount } from '@/features/alerts';
import { useItems } from '@/features/watchlist';
import { cn } from '@/lib/utils';
import { formatMoney, formatPercent } from '@/shared/format/format';
import { strings } from '@/shared/i18n/strings';
import { palettes, usePaletteStore, type Palette } from '@/shared/state/palette';
import { useThemeStore, type Theme } from '@/shared/state/theme';
import { useUiStore } from '@/shared/state/ui';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { healthView } from '@/shared/ui/health-view';
import { ProductImage } from '@/shared/ui/ProductImage';

const s = strings.commandPalette;

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** The typed text, marked inside a name (ignoring case and accents). */
function Highlight({ text, query }: { text: string; query: string }) {
  const needle = plain(query.trim());
  const at = needle ? plain(text).indexOf(needle) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-sm bg-primary/25 px-0.5 text-foreground">
        {text.slice(at, at + needle.length)}
      </mark>
      {text.slice(at + needle.length)}
    </>
  );
}

function IconChip({ icon: Icon, tone }: { icon: LucideIcon; tone: string }) {
  return (
    <span className={cn('relative grid size-8 shrink-0 place-items-center rounded-lg', tone)}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

/** A row whose highlight is one shared bar that glides to whichever row is selected. */
function PaletteItem({
  value,
  keywords,
  active,
  leading,
  trailing,
  checked,
  onSelect,
  children,
}: {
  value: string;
  keywords?: string[];
  active: string;
  leading: ReactNode;
  trailing?: ReactNode;
  checked?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <CommandItem
      value={value}
      keywords={keywords}
      onSelect={onSelect}
      data-checked={checked || undefined}
      className="relative gap-3 rounded-xl! px-2.5 py-2 data-selected:bg-transparent"
    >
      {active === value ? (
        <motion.span
          layoutId="palette-active"
          className="absolute inset-0 rounded-xl bg-muted ring-1 ring-foreground/10"
          transition={{ type: 'spring', stiffness: 620, damping: 44 }}
        />
      ) : null}
      <span className="relative shrink-0">{leading}</span>
      <span className="relative min-w-0 flex-1">{children}</span>
      {trailing ? <span className="relative flex items-center gap-2">{trailing}</span> : null}
      <CornerDownLeft
        className={cn(
          'relative size-3.5 text-muted-foreground transition-opacity',
          active === value ? 'opacity-100' : 'opacity-0',
        )}
        aria-hidden
      />
    </CommandItem>
  );
}

const Count = ({ children, tone }: { children: ReactNode; tone: string }) => (
  <span className={cn('rounded-full px-2 py-0.5 text-[11px] leading-none font-semibold', tone)}>
    {children}
  </span>
);

const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="rounded-md border bg-muted px-1.5 py-0.5 font-sans text-[10px] text-foreground/80">
    {children}
  </kbd>
);

/** Groups arrive one after the other when the palette opens. */
const arrive = (index: number): { className: string; style: CSSProperties } => ({
  className: 'animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both duration-300',
  style: { animationDelay: `${index * 45}ms` },
});

/** Ctrl K, and the dialog. The body below mounts only while open, so the search starts empty every time. */
export function CommandPalette() {
  const open = useUiStore((state) => state.paletteOpen);
  const setOpen = useUiStore((state) => state.setPaletteOpen);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen(!useUiStore.getState().paletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={s.title}
      description={s.description}
      className="top-[14%] duration-200 sm:max-w-xl"
    >
      <PaletteBody />
    </CommandDialog>
  );
}

function PaletteBody() {
  const setOpen = useUiStore((state) => state.setPaletteOpen);
  const requestFocusAdd = useUiStore((state) => state.requestFocusAdd);
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const palette = usePaletteStore((state) => state.palette);
  const setPalette = usePaletteStore((state) => state.setPalette);
  const navigate = useNavigate();
  const { data: items } = useItems();
  const unseen = useUnseenAlertCount();
  const attention = items?.filter((i) => healthView(i.health).needsAttention).length ?? 0;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState('');

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };
  const go = (to: '/' | '/flights' | '/alerts' | '/settings') => run(() => void navigate({ to }));

  const screens: {
    to: '/' | '/flights' | '/alerts' | '/settings';
    label: string;
    icon: LucideIcon;
    badge?: ReactNode;
  }[] = [
    {
      to: '/',
      label: strings.nav.watchlist,
      icon: List,
      badge:
        attention > 0 ? (
          <Count tone="bg-status-bad-bg text-status-bad">{s.needAttention(attention)}</Count>
        ) : null,
    },
    { to: '/flights', label: strings.nav.flights, icon: Plane },
    {
      to: '/alerts',
      label: strings.nav.alerts,
      icon: Bell,
      badge:
        unseen > 0 ? (
          <Count tone="bg-primary text-primary-foreground">{s.newAlerts(unseen)}</Count>
        ) : null,
    },
    { to: '/settings', label: strings.nav.settings, icon: Settings },
  ];
  const themes: { id: Theme; label: string; icon: LucideIcon }[] = [
    { id: 'light', label: strings.theme.light, icon: Sun },
    { id: 'dark', label: strings.theme.dark, icon: Moon },
    { id: 'system', label: strings.theme.system, icon: Laptop },
  ];

  return (
    <>
      <Command value={active} onValueChange={setActive} loop className="p-0">
        <div className="relative border-b p-2.5">
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={s.placeholder}
            className="text-[15px]"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-5 -translate-y-1/2 rounded-md border bg-muted px-1.5 py-0.5 font-sans text-[10px] text-muted-foreground">
            Esc
          </kbd>
        </div>
        <CommandList className="max-h-[min(24rem,58vh)] p-1.5">
          <CommandEmpty>
            <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
              <SearchX className="size-6" aria-hidden />
              <p className="text-sm font-medium text-foreground">{s.emptyTitle}</p>
              <p className="text-xs">{s.emptyHint}</p>
            </div>
          </CommandEmpty>

          <CommandGroup heading={s.actions} {...arrive(0)}>
            <PaletteItem
              value="action:add"
              keywords={[s.add, 'novo', 'colar', 'link']}
              active={active}
              leading={<IconChip icon={Plus} tone="bg-primary text-primary-foreground" />}
              onSelect={() =>
                run(() => {
                  void navigate({ to: '/' }).then(requestFocusAdd);
                })
              }
            >
              {s.add}
            </PaletteItem>
          </CommandGroup>

          <CommandGroup heading={s.screens} {...arrive(1)}>
            {screens.map(({ to, label, icon, badge }) => (
              <PaletteItem
                key={to}
                value={`screen:${to}`}
                keywords={[label]}
                active={active}
                leading={<IconChip icon={icon} tone="bg-foreground/[0.07] text-foreground" />}
                trailing={badge}
                onSelect={() => go(to)}
              >
                {label}
              </PaletteItem>
            ))}
          </CommandGroup>

          {items?.length ? (
            <CommandGroup heading={s.items} {...arrive(2)}>
              {items.map((item) => {
                const change =
                  item.health === 'healthy' ? priceChange(item.price, item.weekAgoPrice) : null;
                const down = change !== null && change.amount < 0;
                return (
                  <PaletteItem
                    key={item.id}
                    value={`item:${item.id}`}
                    keywords={[item.name, item.store]}
                    active={active}
                    leading={
                      <ProductImage
                        category={item.category}
                        imageId={item.hasImage ? item.id : null}
                        className="size-8 rounded-lg"
                      />
                    }
                    trailing={
                      item.health === 'healthy' ? (
                        <>
                          {change && change.amount !== 0 ? (
                            <span
                              className={cn(
                                'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums max-sm:hidden',
                                down
                                  ? 'bg-price-down-bg text-price-down'
                                  : 'bg-price-up-bg text-price-up',
                              )}
                            >
                              {down ? (
                                <TrendingDown className="size-3" aria-hidden />
                              ) : (
                                <TrendingUp className="size-3" aria-hidden />
                              )}
                              {formatPercent(change.ratio)}
                            </span>
                          ) : null}
                          <span className="text-sm font-semibold tabular-nums">
                            {item.price === null ? '' : formatMoney(item.price)}
                          </span>
                        </>
                      ) : (
                        <HealthBadge health={item.health} />
                      )
                    }
                    onSelect={() =>
                      run(() => void navigate({ to: '/item/$id', params: { id: item.id } }))
                    }
                  >
                    <span className="block truncate text-sm font-medium">
                      <Highlight text={item.name} query={query} />
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      <Highlight text={item.store} query={query} />
                    </span>
                  </PaletteItem>
                );
              })}
            </CommandGroup>
          ) : null}

          <CommandGroup heading={s.appearance} {...arrive(3)}>
            {themes.map(({ id, label, icon }) => (
              <PaletteItem
                key={id}
                value={`theme:${id}`}
                keywords={[s.theme, label]}
                active={active}
                checked={theme === id}
                leading={<IconChip icon={icon} tone="bg-foreground/[0.07] text-foreground" />}
                onSelect={() => run(() => setTheme(id))}
              >
                {s.theme}: {label}
              </PaletteItem>
            ))}
            {palettes.map((name: Palette) => (
              <PaletteItem
                key={name}
                value={`palette:${name}`}
                keywords={[strings.palette.label, strings.palette[name]]}
                active={active}
                checked={palette === name}
                leading={
                  <span className="relative grid size-8 shrink-0 place-items-center">
                    <span
                      data-swatch={name}
                      className="size-5 rounded-full bg-[var(--brand-500)] ring-2 ring-background"
                    />
                  </span>
                }
                onSelect={() => run(() => setPalette(name))}
              >
                {strings.palette.label}: {strings.palette[name]}
              </PaletteItem>
            ))}
          </CommandGroup>
        </CommandList>
        <div className="flex items-center gap-4 border-t px-4 py-2.5 text-xs text-muted-foreground max-sm:hidden">
          <span className="flex items-center gap-1.5">
            <Kbd>↑↓</Kbd>
            {s.hints.navigate}
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↵</Kbd>
            {s.hints.open}
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <Kbd>Esc</Kbd>
            {s.hints.close}
          </span>
        </div>
      </Command>
    </>
  );
}
