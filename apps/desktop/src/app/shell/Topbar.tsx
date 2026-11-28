import { Link, useRouterState } from '@tanstack/react-router';
import {
  Bell,
  List,
  Moon,
  Plane,
  Search,
  Settings,
  Sun,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';

import { useUnseenAlertCount } from '@/features/alerts';
import { useItems } from '@/features/watchlist';
import { cn } from '@/lib/utils';
import { strings } from '@/shared/i18n/strings';
import { useThemeStore } from '@/shared/state/theme';
import { useUiStore } from '@/shared/state/ui';
import { healthView } from '@/shared/ui/health-view';

type To = '/' | '/flights' | '/alerts' | '/settings';
type NavItem = { to: To; label: string; icon: LucideIcon };

const navItems: NavItem[] = [
  { to: '/', label: strings.nav.watchlist, icon: List },
  { to: '/flights', label: strings.nav.flights, icon: Plane },
  { to: '/alerts', label: strings.nav.alerts, icon: Bell },
  { to: '/settings', label: strings.nav.settings, icon: Settings },
];

const isActive = (to: To, path: string) =>
  to === '/'
    ? path === '/' || path.startsWith('/item')
    : to === '/flights'
      ? path.startsWith('/flight')
      : path.startsWith(to);

const iconButton =
  'inline-flex size-9 max-md:size-11 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';

function useBadges(): Record<To, { value: number; bad: boolean }> {
  const unseen = useUnseenAlertCount();
  const { data: items } = useItems();
  const attention = items?.filter((i) => healthView(i.health).needsAttention).length ?? 0;
  return {
    '/': { value: attention, bad: true },
    '/flights': { value: 0, bad: false },
    '/alerts': { value: unseen, bad: false },
    '/settings': { value: 0, bad: false },
  };
}

function Count({ value, bad, active }: { value: number; bad: boolean; active?: boolean }) {
  if (value === 0) return null;
  return (
    <span
      className={cn(
        'min-w-[18px] rounded-full px-1 text-center text-[10px] leading-[18px] font-semibold tabular-nums',
        bad ? 'bg-status-bad text-white' : active ? 'bg-background/20' : 'bg-foreground/10',
      )}
    >
      {value}
    </span>
  );
}

function useToggleTheme() {
  const setTheme = useThemeStore((s) => s.setTheme);
  return () => setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
}

/** Sun and moon swap by turning and scaling, in step with the circular reveal of the new theme. */
function ThemeIcon() {
  const base =
    'absolute inset-0 size-[18px] transition-all duration-500 ease-out motion-reduce:transition-none';
  return (
    <span className="relative size-[18px]">
      <Sun className={`${base} scale-100 rotate-0 dark:scale-0 dark:-rotate-90`} aria-hidden />
      <Moon className={`${base} scale-0 rotate-90 dark:scale-100 dark:rotate-0`} aria-hidden />
    </span>
  );
}

function Logo() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2.5 rounded-lg font-medium tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <TrendingDown className="size-[18px]" aria-hidden />
      </span>
      {strings.appName}
    </Link>
  );
}

function DesktopTopbar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const badges = useBadges();
  const openSearch = useUiStore((s) => s.setPaletteOpen);
  const toggleTheme = useToggleTheme();

  return (
    <header className="hidden h-14 shrink-0 items-center gap-6 border-b bg-sidebar px-5 md:flex">
      <Logo />
      <nav className="flex items-center gap-1">
        {navItems.map(({ to, label }) => {
          const active = isActive(to, path);
          return (
            <Link
              key={to}
              to={to}
              className={cn(
                'relative flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                active ? 'text-background' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {active ? (
                <motion.span
                  layoutId="topbar-active"
                  className="absolute inset-0 rounded-lg bg-foreground"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                />
              ) : null}
              <span className="relative">{label}</span>
              <span className="relative">
                <Count {...badges[to]} active={active} />
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => openSearch(true)}
          className="flex h-9 w-72 items-center gap-2 rounded-lg border bg-background px-3 text-sm text-muted-foreground transition-colors outline-none hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Search className="size-4" aria-hidden />
          <span>{strings.nav.search}</span>
          <kbd className="ml-auto rounded border bg-muted px-1.5 font-sans text-[10px]">Ctrl K</kbd>
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          className={iconButton}
          aria-label={strings.theme.label}
          title={strings.theme.label}
        >
          <ThemeIcon />
        </button>
      </div>
    </header>
  );
}

function MobileBars() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const badges = useBadges();
  const openSearch = useUiStore((s) => s.setPaletteOpen);
  const toggleTheme = useToggleTheme();

  return (
    <div className="md:hidden">
      <header className="flex shrink-0 items-center justify-between border-b px-4 py-3">
        <Logo />
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => openSearch(true)}
            className={iconButton}
            aria-label={strings.nav.search}
          >
            <Search className="size-[18px]" aria-hidden />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className={iconButton}
            aria-label={strings.theme.label}
          >
            <ThemeIcon />
          </button>
        </div>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background pb-[env(safe-area-inset-bottom)]">
        {navItems.map(({ to, label, icon: Icon }) => {
          const active = isActive(to, path);
          const badge = badges[to];
          return (
            <Link
              key={to}
              to={to}
              className={cn(
                'relative flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                active ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              <span className="relative">
                <Icon className="size-5" aria-hidden />
                {badge.value > 0 ? (
                  <span
                    className={cn(
                      'absolute -top-1 -right-2 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold',
                      badge.bad ? 'bg-status-bad text-white' : 'bg-primary text-primary-foreground',
                    )}
                  >
                    {badge.value}
                  </span>
                ) : null}
              </span>
              {label}
              {active ? (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function Topbar() {
  return (
    <>
      <DesktopTopbar />
      <MobileBars />
    </>
  );
}
