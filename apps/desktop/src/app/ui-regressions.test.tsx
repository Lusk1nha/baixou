import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { App } from './App';
import { router } from './router';

afterEach(cleanup);

// jsdom has neither; the app reads the media query and the chart observes its size.
Object.defineProperty(window, 'matchMedia', {
  value: (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }),
});
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

it('Escape closes the manual price form and gives the focus back to the pencil', async () => {
  render(<App />);
  await router.navigate({ to: '/item/$id', params: { id: 'macbook' } });

  const pencil = await screen.findByRole('button', { name: 'Informar o preço da Amazon' });
  fireEvent.click(pencil);
  const input = await screen.findByLabelText('Preço na Amazon');
  fireEvent.keyDown(input, { key: 'Escape' });

  await waitFor(() => expect(screen.queryByLabelText('Preço na Amazon')).toBeNull());
  expect(document.activeElement).toBe(pencil);
});

it('names the dialog close button in Portuguese', async () => {
  render(<App />);
  await router.navigate({ to: '/' });
  fireEvent.click(await screen.findByRole('button', { name: 'Adicionar produto' }));
  expect(await screen.findByRole('button', { name: 'Fechar' })).toBeTruthy();
});
