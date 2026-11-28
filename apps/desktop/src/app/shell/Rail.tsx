import { Link, useRouterState } from '@tanstack/react-router';
import {
  Bell,
  List,
  Moon,
  Search,
  Settings,
  Sun,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUnseenAlertCount } from '@/features/alerts';
import { useItems } from '@/features/watchlist';
import { cn } from '@/lib/utils';
import { strings } from '@/shared/i18n/strings';
import { useThemeStore } from '@/shared/state/theme';
import { useUiStore } from '@/shared/state/ui';
import { healthView } from '@/shared/ui/health-view';

type To = '/' | '/alerts' | '/settings';
type NavItem = { to: To; label: string; icon: LucideIcon };

const navItems: NavItem[] = [
  { to: '/', label: strings.nav.watchlist, icon: List },
  { to: '/alerts', label: strings.nav.alerts, icon: Bell },
  { to: '/settings', label: strings.nav.settings, icon: Settings },
];

const isActive = (to: To, path: string) =>
  to === '/' ? path === '/' || path.startsWith('/item') : path.startsWith(to);

const iconButton =
  'relative inline-flex size-10 items-center justify-center rounded-xl text-muted-foreground transition-colors outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';

function useBadges(): Record<To, { value: number; bad: boolean }> {
  const unseen = useUnseenAlertCount();
  const { data: items } = useItems();
  const attention = items?.filter((i) => healthView(i.health).needsAttention).length ?? 0;
  return {
    '/': { value: attention, bad: true },
    '/alerts': { value: unseen, bad: false },
    '/settings': { value: 0, bad: false },
  };
}

function Dot({ value, bad }: { value: number; bad: boolean }) {
  if (value === 0) return null;
  return (
    <span
      className={cn(
        'absolute -top-0.5 -right-0.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold tabular-nums ring-2 ring-background',
        bad ? 'bg-status-bad text-white' : 'bg-primary text-primary-foreground',
      )}
    >
      {value}
    </span>
  );
}

function Hint({ label, children }: { label: string; children: React.ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right" sideOffset={10}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function useToggleTheme() {
  const setTheme = useThemeStore((s) => s.setTheme);
  return () => setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
}

function ThemeIcon() {
  return (
    <>
      <Sun className="size-[18px] dark:hidden" aria-hidden />
      <Moon className="hidden size-[18px] dark:block" aria-hidden />
    </>
  );
}

function DesktopRail() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const badges = useBadges();
  const openSearch = useUiStore((s) => s.setPaletteOpen);
  const toggleTheme = useToggleTheme();

  return (
    <aside className="hidden w-[68px] shrink-0 flex-col items-center gap-1 border-r bg-sidebar/60 py-4 backdrop-blur-xl md:flex">
      <Link
        to="/"
        aria-label={strings.appName}
        className="mb-5 flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-[0_8px_24px_-8px_var(--primary)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <TrendingDown className="size-5" aria-hidden />
      </Link>
      <nav className="flex flex-col gap-1">
        {navItems.map(({ to, label, icon: Icon }) => {
          const active = isActive(to, path);
          return (
            <Hint key={to} label={label}>
              <Link
                to={to}
                aria-label={label}
                className={cn(
                  iconButton,
                  active &&
                    'text-primary-foreground hover:bg-transparent hover:text-primary-foreground',
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="rail-active"
                    className="absolute inset-0 rounded-xl bg-primary shadow-[0_8px_20px_-8px_var(--primary)]"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                ) : null}
                <Icon className="relative size-[18px]" aria-hidden />
                <Dot {...badges[to]} />
              </Link>
            </Hint>
          );
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-1">
        <Hint label={`${strings.nav.search} (Ctrl K)`}>
          <button
            type="button"
            onClick={() => openSearch(true)}
            className={iconButton}
            aria-label={strings.nav.search}
          >
            <Search className="size-[18px]" aria-hidden />
          </button>
        </Hint>
        <Hint label={strings.theme.label}>
          <button
            type="button"
            onClick={toggleTheme}
            className={iconButton}
            aria-label={strings.theme.label}
          >
            <ThemeIcon />
          </button>
        </Hint>
      </div>
    </aside>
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
        <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <TrendingDown className="size-4" aria-hidden />
          </span>
          {strings.appName}
        </Link>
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
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
        {navItems.map(({ to, label, icon: Icon }) => {
          const active = isActive(to, path);
          return (
            <Link
              key={to}
              to={to}
              className={cn(
                'relative flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <span className="relative">
                <Icon className="size-5" aria-hidden />
                <Dot {...badges[to]} />
              </span>
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function Rail() {
  return (
    <>
      <DesktopRail />
      <MobileBars />
    </>
  );
}
