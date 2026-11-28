import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { GatewayProvider } from '@/app/providers/GatewayProvider';
import { createFakeGateway } from '@/infrastructure/fake/fake-gateway';

import { EntryGate } from './index';

const gate = (
  <GatewayProvider gateway={createFakeGateway('demo')}>
    <EntryGate>
      <p>app</p>
    </EntryGate>
  </GatewayProvider>
);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

async function enter() {
  render(gate);
  expect(screen.queryByRole('button', { name: 'Entrar' })).toBeNull();
  // The way in appears after ~1s; real timers keep the animations honest.
  fireEvent.click(await screen.findByRole('button', { name: 'Entrar' }, { timeout: 2500 }));
}

it('shows the way in after 1s, then the tour on the first run only', async () => {
  await enter();
  fireEvent.click(await screen.findByRole('button', { name: 'Pular' }));
  await waitFor(() => expect(screen.getByText('app')).toBeTruthy());
  expect(JSON.parse(localStorage.getItem('baixou-intro') ?? '{}').state.seen).toBe(true);
});

it('enters on its own after the loading once the tour was seen, with no button', async () => {
  localStorage.setItem('baixou-intro', JSON.stringify({ state: { seen: true }, version: 0 }));
  render(gate);
  expect(screen.queryByRole('button', { name: 'Entrar' })).toBeNull();
  expect(screen.getByRole('progressbar')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('app')).toBeTruthy(), { timeout: 2500 });
  expect(screen.queryByRole('button', { name: 'Pular' })).toBeNull();
});
