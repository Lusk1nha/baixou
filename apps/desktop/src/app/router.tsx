import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';

import { AlertsPage } from '@/features/alerts';
import { FlightPage, FlightsPage } from '@/features/flights';
import { ItemPage } from '@/features/item';
import { DiagnosticsPage, SettingsPage } from '@/features/settings';
import { WatchlistPage } from '@/features/watchlist';

import { AppShell } from './shell/AppShell';

// Routes from docs/SCREENS.md. Pages are small for now; they become lazy when they grow.
const rootRoute = createRootRoute({ component: AppShell });

const itemRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/item/$id',
  component: function ItemRoute() {
    const { id } = itemRoute.useParams();
    // key: a different item starts with fresh local state (goals draft, chart period)
    return <ItemPage key={id} id={id} />;
  },
});

const flightRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/flight/$id',
  component: function FlightRoute() {
    const { id } = flightRoute.useParams();
    return <FlightPage key={id} id={id} />;
  },
});

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: WatchlistPage }),
  itemRoute,
  createRoute({ getParentRoute: () => rootRoute, path: '/flights', component: FlightsPage }),
  flightRoute,
  createRoute({ getParentRoute: () => rootRoute, path: '/alerts', component: AlertsPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: SettingsPage }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/diagnostics',
    component: DiagnosticsPage,
  }),
]);

export const router = createRouter({ routeTree, scrollRestoration: true });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
