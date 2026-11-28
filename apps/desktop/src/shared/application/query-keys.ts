/** Query keys shared by every feature, so one mutation can refresh what other screens show. */
export const keys = {
  items: ['items'] as const,
  item: (id: string) => ['item', id] as const,
  manualSearches: (id: string) => ['manual-searches', id] as const,
  alerts: ['alerts'] as const,
  flights: ['flights'] as const,
  flight: (id: string) => ['flight', id] as const,
  stores: ['stores'] as const,
  settings: ['settings'] as const,
  diagnostics: ['diagnostics'] as const,
  update: ['update'] as const,
  image: (id: string) => ['image', id] as const,
};
