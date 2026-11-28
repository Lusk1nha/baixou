import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { DemoScenario } from '@/domain';
import { StoreSnackbars } from '@/features/watchlist';
import { createFakeGateway } from '@/infrastructure/fake/fake-gateway';
import { keys } from '@/shared/application/query-keys';

import { GatewayProvider } from './providers/GatewayProvider';

// jsdom has no matchMedia: a wide screen is enough here.
beforeEach(() => {
  window.matchMedia = (query: string) =>
    ({
      matches: true,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
});
afterEach(cleanup);

function renderWith(scenario: DemoScenario) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GatewayProvider gateway={createFakeGateway(scenario)}>
        <StoreSnackbars items={[]} />
      </GatewayProvider>
    </QueryClientProvider>,
  );
  // The stores have really answered (not just "nothing yet").
  return () => waitFor(() => expect(client.getQueryState(keys.stores)?.status).toBe('success'));
}

describe('Blocked store snackbar', () => {
  it('floats a card for a blocked store and closing it hides only that card', async () => {
    renderWith('demo');
    expect(await screen.findByText(/Mercado Livre está bloqueando/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar com navegador' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    await waitFor(() => expect(screen.queryByText(/está bloqueando/)).toBeNull());
  });

  it('turns into its answer after an action, then leaves by itself', async () => {
    renderWith('demo');
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar com navegador' }));
    expect(await screen.findByText(/Vamos tentar de novo/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tentar com navegador' })).toBeNull();
    await waitFor(() => expect(screen.queryByText(/Vamos tentar de novo/)).toBeNull(), {
      timeout: 4000,
    });
  });

  it('shows nothing when no store is blocked', async () => {
    const answered = renderWith('healthy');
    await answered();
    expect(screen.queryByText(/está bloqueando/)).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
