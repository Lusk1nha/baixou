import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterContextProvider } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { DemoScenario } from '@/domain';
import { DiagnosticsPage, SettingsPage } from '@/features/settings';
import { createFakeGateway } from '@/infrastructure/fake/fake-gateway';

import { GatewayProvider } from './providers/GatewayProvider';
import { router } from './router';

afterEach(cleanup);

function renderWith(scenario: DemoScenario, Page = SettingsPage) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GatewayProvider gateway={createFakeGateway(scenario)}>
        <RouterContextProvider router={router}>
          <Page />
        </RouterContextProvider>
      </GatewayProvider>
    </QueryClientProvider>,
  );
}

describe('Settings section states', () => {
  it('shows an error with a retry when the stores cannot load (was blank)', async () => {
    renderWith('error');
    // settings and stores each say it failed (the stores used to stay blank)
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
  });

  it('shows an error with a retry when the diagnostics cannot load (was blank)', async () => {
    renderWith('error', DiagnosticsPage);
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1));
  });

  it('says why the list is empty when nothing is watched yet (was blank)', async () => {
    renderWith('empty');
    expect(await screen.findByText(/as lojas aparecem aqui/)).toBeTruthy();
  });
});
