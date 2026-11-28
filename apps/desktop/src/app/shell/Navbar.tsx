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

const roundButton =
  'inline-flex size-10 items-center justify-center rounded-full border bg-[var(--tile-bg)] text-muted-foreground shadow-[var(--tile-shadow)] backdrop-blur-xl transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';

function Logo() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2.5 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-[0_8px_20px_-8px_var(--primary)]">
        <TrendingDown className="size-5" aria-hidden />
      </span>
      <span className="text-lg font-semibold tracking-tight">{strings.appName}</span>
    </Link>
  );
}

function Count({ value, tone }: { value: number; tone: 'primary' | 'bad' }) {
  if (value === 0) return null;
  return (
    <span
      className={cn(
        'min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold tabular-nums',
        tone === 'primary'
          ? 'bg-primary text-primary-foreground'
          : 'bg-status-bad-bg text-status-bad',
      )}
    >
      {value}
    </span>
  );
}

function NavLinks({ id, mobile }: { id: string; mobile?: boolean }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const unseen = useUnseenAlertCount();
  const { data: items } = useItems();
  const attention = items?.filter((i) => healthView(i.health).needsAttention).length ?? 0;
  const counts: Record<To, ReactCount> = {
    '/': { value: attention, tone: 'bad' },
    '/alerts': { value: unseen, tone: 'primary' },
    '/settings': { value: 0, tone: 'primary' },
  };

  return (
    <nav
      className={cn(
        'flex items-center gap-1 tile rounded-full p-1',
        mobile && 'w-full justify-between',
      )}
    >
      {navItems.map(({ to, label, icon: Icon }) => {
        const active = isActive(to, path);
        return (
          <Link
            key={to}
            to={to}
            className={cn(
              'relative flex h-10 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              mobile && 'h-12 flex-1 flex-col gap-0.5 px-2 text-[11px]',
              active ? 'text-background' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active ? (
              <motion.span
                layoutId={id}
                className="absolute inset-0 rounded-full bg-foreground"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className="relative flex items-center gap-2">
              <Icon className={cn('size-4', mobile && 'size-5')} aria-hidden />
              {mobile ? null : label}
              <Count {...counts[to]} />
            </span>
            {mobile ? <span className="relative">{label}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

type ReactCount = { value: number; tone: 'primary' | 'bad' };

function ThemeToggle() {
  const setTheme = useThemeStore((s) => s.setTheme);
  const toggle = () =>
    setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
  return (
    <button type="button" onClick={toggle} className={roundButton} title={strings.theme.label}>
      <Sun className="size-4.5 dark:hidden" aria-hidden />
      <Moon className="hidden size-4.5 dark:block" aria-hidden />
      <span className="sr-only">{strings.theme.label}</span>
    </button>
  );
}

function SearchButton({ compact }: { compact?: boolean }) {
  const open = useUiStore((s) => s.setPaletteOpen);
  return (
    <button
      type="button"
      onClick={() => open(true)}
      title={strings.nav.search}
      className={cn(roundButton, !compact && 'w-auto gap-2 px-4 text-sm')}
    >
      <Search className="size-4.5" aria-hidden />
      {compact ? (
        <span className="sr-only">{strings.nav.search}</span>
      ) : (
        <>
          <span>{strings.nav.search}</span>
          <kbd className="rounded-md border bg-muted px-1.5 font-sans text-[10px]">Ctrl K</kbd>
        </>
      )}
    </button>
  );
}

export function Navbar() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-4 px-4 pt-4 sm:px-8 md:pt-5">
        <Logo />
        <div className="hidden md:block">
          <NavLinks id="nav-pill" />
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden md:block">
            <SearchButton />
          </div>
          <div className="md:hidden">
            <SearchButton compact />
          </div>
          <ThemeToggle />
        </div>
      </header>
      <div className="fixed inset-x-3 bottom-3 z-30 rounded-full bg-background/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <NavLinks id="nav-pill-mobile" mobile />
      </div>
    </>
  );
}
