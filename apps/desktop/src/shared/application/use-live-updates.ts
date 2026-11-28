import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { keys } from './query-keys';
import { useGateway } from './use-gateway';

/**
 * Observer on the UI side: when the backend changes something on its own (a scheduled check, an alert), refresh
 * what the screens show. One subscription for the whole app, mounted at the root.
 */
export function useLiveUpdates() {
  const gateway = useGateway();
  const client = useQueryClient();
  useEffect(
    () =>
      gateway.subscribe(() => {
        for (const key of [
          keys.items,
          ['item'],
          keys.flights,
          ['flight'],
          keys.alerts,
          keys.stores,
          keys.diagnostics,
        ]) {
          void client.invalidateQueries({ queryKey: key });
        }
      }),
    [gateway, client],
  );
}
