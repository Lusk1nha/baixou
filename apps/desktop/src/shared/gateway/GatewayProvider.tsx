import { isTauri } from '@tauri-apps/api/core';
import { useState, type ReactNode } from 'react';

import { createFakeGateway, readScenario } from './fake/fake-gateway';
import { createTauriGateway } from './tauri/tauri-gateway';
import type { Gateway } from './types';
import { GatewayContext } from './use-gateway';

/** Picks the gateway for the whole app: the real engine in the desktop window, the fake one in the browser. */
export function GatewayProvider({ children, gateway }: { children: ReactNode; gateway?: Gateway }) {
  const [value] = useState(
    () => gateway ?? (isTauri() ? createTauriGateway() : createFakeGateway(readScenario())),
  );
  return <GatewayContext value={value}>{children}</GatewayContext>;
}
