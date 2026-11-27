import { useState, type ReactNode } from 'react';

import { createFakeGateway, readScenario } from './fake/fake-gateway';
import type { Gateway } from './types';
import { GatewayContext } from './use-gateway';

/**
 * Picks the gateway for the whole app. Until the real engine lands (Phase 3) the fake one is used
 * both in the browser and in the desktop window.
 */
export function GatewayProvider({ children, gateway }: { children: ReactNode; gateway?: Gateway }) {
  const [value] = useState(() => gateway ?? createFakeGateway(readScenario()));
  return <GatewayContext value={value}>{children}</GatewayContext>;
}
