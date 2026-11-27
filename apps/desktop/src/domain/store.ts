/** How one store (host) is answering: rung of the fetch ladder and circuit breaker (docs/SOURCES.md). */
export type StoreHealth = {
  host: string;
  store: string;
  items: number;
  /** 0..1 over the last 7 days. */
  successRate: number;
  rung: 1 | 2 | 3 | 4;
  state: 'ok' | 'blocked' | 'paused';
};
