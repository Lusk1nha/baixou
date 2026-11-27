/** Derived by the backend from status and recent checks (docs/SOURCES.md). */
export type ItemHealth =
  'healthy' | 'stale' | 'blocked' | 'price_not_found' | 'gone' | 'out_of_stock' | 'paused';

/** How serious a health state is: drives colour and the "needs attention" filter. */
export type HealthTone = 'ok' | 'warn' | 'bad' | 'idle';

const tones: Record<ItemHealth, HealthTone> = {
  healthy: 'ok',
  stale: 'warn',
  blocked: 'bad',
  price_not_found: 'bad',
  gone: 'bad',
  out_of_stock: 'idle',
  paused: 'idle',
};

export const healthTone = (health: ItemHealth): HealthTone => tones[health];

/** Shown in the "Precisa de atenção" filter and counted in the tray badge. */
export const needsAttention = (health: ItemHealth): boolean =>
  tones[health] === 'bad' || tones[health] === 'warn';
