import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { DemoScenario } from '@/domain';
import { createFakeGateway } from '@/infrastructure/fake/fake-gateway';
import { GatewayProvider } from '@/app/providers/GatewayProvider';

import { StoresSettings } from './StoresSettings';

afterEach(cleanup);

function renderWith(scenario: DemoScenario) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GatewayProvider gateway={createFakeGateway(scenario)}>
        <StoresSettings />
      </GatewayProvider>
    </QueryClientProvider>,
  );
}

describe('StoresSettings states', () => {
  it('shows an error with a retry when the stores cannot load (was blank)', async () => {
    renderWith('error');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });

  it('says why the list is empty when nothing is watched yet (was blank)', async () => {
    renderWith('empty');
    expect(await screen.findByText(/as lojas aparecem aqui/)).toBeTruthy();
  });
});
