import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { DemoScenario } from '@/domain';
import { createFakeGateway } from '@/infrastructure/fake/fake-gateway';
import { keys } from '@/shared/application/query-keys';

import { GatewayProvider } from './providers/GatewayProvider';
import { UpdateBanner } from './shell/UpdateBanner';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function renderWith(scenario: DemoScenario) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <GatewayProvider gateway={createFakeGateway(scenario)}>
        <UpdateBanner />
      </GatewayProvider>
    </QueryClientProvider>,
  );
  // The check has really answered (not just "nothing yet").
  return () => waitFor(() => expect(client.getQueryState(keys.update)?.status).toBe('success'));
}

describe('Update notice', () => {
  it('shows a newer version and dismissing hides that version only', async () => {
    renderWith('demo');
    expect(await screen.findByText('O Baixou 0.2.0 já está disponível')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Depois' }));
    await waitFor(() => expect(screen.queryByText(/já está disponível/)).toBeNull());
    expect(localStorage.getItem('baixou.update-dismissed')).toBe('0.2.0');
  });

  it('offers to update in place when the install can replace itself, and shows the download', async () => {
    renderWith('demo');
    fireEvent.click(await screen.findByRole('button', { name: 'Atualizar agora' }));
    expect(await screen.findByRole('button', { name: /Baixando/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Depois' }).hasAttribute('disabled')).toBe(true);
  });

  it('stays quiet when the app is up to date', async () => {
    const answered = renderWith('healthy');
    await answered();
    expect(screen.queryByText(/já está disponível/)).toBeNull();
  });

  it('does not show a version already dismissed', async () => {
    localStorage.setItem('baixou.update-dismissed', '0.2.0');
    const answered = renderWith('demo');
    await answered();
    expect(screen.queryByText(/já está disponível/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
