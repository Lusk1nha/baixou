import { isTauri } from '@tauri-apps/api/core';

import type { Gateway } from '@/domain';

import { createFakeGateway } from './fake/fake-gateway';
import { readScenario } from './fake/scenario';
import { createTauriGateway } from './tauri/tauri-gateway';

/** Factory: the real engine inside the desktop window, the fake backend in a plain browser (`pnpm dev:web`). */
export function createGateway(): Gateway {
  return isTauri() ? createTauriGateway() : createFakeGateway(readScenario());
}
