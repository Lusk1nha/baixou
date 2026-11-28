import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterContextProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SettingsPage } from '@/features/settings';
import { createFakeGateway } from '@/infrastructure/fake/fake-gateway';

import { GatewayProvider } from './providers/GatewayProvider';
import { router } from './router';

beforeEach(() => localStorage.setItem('baixou-intro', '{"state":{"seen":true,"name":"Lucas"}}'));
afterEach(cleanup);

function setup() {
  const resetApp = vi.fn(() => Promise.resolve());
  const restartApp = vi.fn(() => Promise.resolve());
  const gateway = { ...createFakeGateway('healthy'), resetApp, restartApp };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GatewayProvider gateway={gateway}>
        <RouterContextProvider router={router}>
          <SettingsPage />
        </RouterContextProvider>
      </GatewayProvider>
    </QueryClientProvider>,
  );
  return { resetApp, restartApp };
}

it('asks first: opening the dialog or cancelling erases nothing', async () => {
  const { resetApp } = setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Apagar tudo…' }));
  expect(await screen.findByRole('alertdialog')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(resetApp).not.toHaveBeenCalled();
  expect(localStorage.getItem('baixou-intro')).not.toBeNull();
});

it('confirming erases the data, forgets the preferences and restarts', async () => {
  const { resetApp, restartApp } = setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Apagar tudo…' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Apagar tudo' }));
  await waitFor(() => expect(restartApp).toHaveBeenCalledTimes(1));
  expect(resetApp).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('baixou-intro')).toBeNull();
});
