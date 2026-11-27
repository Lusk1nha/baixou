import { createContext, use } from 'react';

import type { Gateway } from '@/domain';

export const GatewayContext = createContext<Gateway | null>(null);

export function useGateway(): Gateway {
  const gateway = use(GatewayContext);
  if (!gateway) throw new Error('useGateway must be used inside GatewayProvider');
  return gateway;
}
