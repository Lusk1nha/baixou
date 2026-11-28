import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { DemoScenario } from '@/domain';
import { SettingsPage } from '@/features/settings';
import { createFakeGateway } from '@/infrastructure/fake/fake-gateway';

import { GatewayProvider } from './providers/GatewayProvider';

afterEach(cleanup);

function renderWith(scenario: DemoScenario) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GatewayProvider gateway={createFakeGateway(scenario)}>
        <SettingsPage />
      </GatewayProvider>
    </QueryClientProvider>,
  );
}

describe('Settings section states', () => {
  it('shows an error with a retry when the stores cannot load (was blank)', async () => {
    renderWith('error');
    // settings, stores and diagnostics each say it failed (stores and diagnostics used to stay blank)
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(3));
  });

  it('says why the list is empty when nothing is watched yet (was blank)', async () => {
    renderWith('empty');
    expect(await screen.findByText(/as lojas aparecem aqui/)).toBeTruthy();
  });
});
