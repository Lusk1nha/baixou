import { Link } from '@tanstack/react-router';
import { Bell, List, Search, Settings, TrendingDown, type LucideIcon } from 'lucide-react';

import { useUnseenAlertCount } from '@/features/alerts';
import { useItems } from '@/features/watchlist';
import { healthView } from '@/shared/domain/item-health-view';
import { strings } from '@/shared/i18n/strings';
import { useUiStore } from '@/stores/ui';

type NavItem = { to: '/' | '/alerts' | '/settings'; label: string; icon: LucideIcon };

const navItems: NavItem[] = [
  { to: '/', label: strings.nav.watchlist, icon: List },
  { to: '/alerts', label: strings.nav.alerts, icon: Bell },
  { to: '/settings', label: strings.nav.settings, icon: Settings },
];

const itemClass =
  'relative flex h-9 items-center justify-center gap-2.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 md:justify-start';

function Count({ value, tone }: { value: number; tone: 'primary' | 'bad' }) {
  if (value === 0) return null;
  return (
    <span
      className={
        'absolute top-1 right-1 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold tabular-nums md:static md:ml-auto md:min-w-5 md:text-[11px] md:leading-5 ' +
        (tone === 'primary'
          ? 'bg-primary text-primary-foreground'
          : 'bg-status-bad-bg text-status-bad')
      }
    >
      {value}
    </span>
  );
}

export function Sidebar() {
  const unseen = useUnseenAlertCount();
  const { data: items } = useItems();
  const attention = items?.filter((i) => healthView(i.health).needsAttention).length ?? 0;
  const openPalette = useUiStore((state) => state.setPaletteOpen);

  const counts: Record<NavItem['to'], { value: number; tone: 'primary' | 'bad' }> = {
    '/': { value: attention, tone: 'bad' },
    '/alerts': { value: unseen, tone: 'primary' },
    '/settings': { value: 0, tone: 'primary' },
  };

  return (
    <aside className="flex w-16 shrink-0 flex-col border-r bg-sidebar px-2 py-4 text-sidebar-foreground md:w-56 md:px-3">
      <div className="mb-5 flex items-center gap-2.5 px-1.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <TrendingDown className="size-4.5" aria-hidden />
        </div>
        <div className="hidden min-w-0 md:block">
          <p className="text-sm leading-tight font-semibold">{strings.appName}</p>
          <p className="truncate text-xs text-muted-foreground">{strings.tagline}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => openPalette(true)}
        title={strings.nav.search}
        className={`${itemClass} mb-3 border bg-card md:justify-start`}
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="hidden md:inline">{strings.nav.search}</span>
        <kbd className="ml-auto hidden rounded border bg-muted px-1.5 font-sans text-[10px] md:inline">
          Ctrl K
        </kbd>
      </button>
      <nav className="flex flex-col gap-0.5">
        {navItems.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to === '/' }}
            title={label}
            className={`${itemClass} data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium data-[status=active]:text-sidebar-accent-foreground`}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="hidden md:inline">{label}</span>
            <Count {...counts[to]} />
          </Link>
        ))}
      </nav>
    </aside>
  );
}
