import { useState, type ReactNode } from 'react';

import type { Gateway } from '@/domain';
import { createGateway } from '@/infrastructure/create-gateway';
import { GatewayContext } from '@/shared/application/use-gateway';

/** Injects the gateway adapter into the app (composition root). Tests pass their own. */
export function GatewayProvider({ children, gateway }: { children: ReactNode; gateway?: Gateway }) {
  const [value] = useState(() => gateway ?? createGateway());
  return <GatewayContext value={value}>{children}</GatewayContext>;
}
