import { Link } from '@tanstack/react-router';
import { Bell, List, Settings, TrendingDown, type LucideIcon } from 'lucide-react';

import { strings } from '@/shared/i18n/strings';

type NavItem = { to: '/' | '/alerts' | '/settings'; label: string; icon: LucideIcon };

const navItems: NavItem[] = [
  { to: '/', label: strings.nav.watchlist, icon: List },
  { to: '/alerts', label: strings.nav.alerts, icon: Bell },
  { to: '/settings', label: strings.nav.settings, icon: Settings },
];

export function Sidebar() {
  return (
    <aside className="flex w-16 shrink-0 flex-col border-r bg-sidebar px-2 py-4 text-sidebar-foreground md:w-56 md:px-3">
      <div className="mb-6 flex items-center gap-2.5 px-1.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <TrendingDown className="size-4.5" aria-hidden />
        </div>
        <div className="hidden min-w-0 md:block">
          <p className="text-sm leading-tight font-semibold">{strings.appName}</p>
          <p className="truncate text-xs text-muted-foreground">{strings.tagline}</p>
        </div>
      </div>
      <nav className="flex flex-col gap-0.5">
        {navItems.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to === '/' }}
            title={label}
            className="flex h-9 items-center justify-center gap-2.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium data-[status=active]:text-sidebar-accent-foreground md:justify-start"
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="hidden md:inline">{label}</span>
          </Link>
        ))}
      </nav>
    </aside>
  );
}
