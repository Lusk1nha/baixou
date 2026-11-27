import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';

import { AlertsPage } from '@/features/alerts';
import { SettingsPage } from '@/features/settings';
import { WatchlistPage } from '@/features/watchlist';

import { AppShell } from './shell/AppShell';

// Routes from docs/SCREENS.md. Pages are small for now; they become lazy when they grow.
const rootRoute = createRootRoute({ component: AppShell });

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: WatchlistPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/alerts', component: AlertsPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: SettingsPage }),
]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
