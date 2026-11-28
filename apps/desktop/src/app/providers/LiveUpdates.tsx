import { useEffect } from 'react';

import { useGateway } from '@/shared/application/use-gateway';
import { useLiveUpdates } from '@/shared/application/use-live-updates';

import { router } from '../router';

/** Mounts the one backend-events subscription for the whole app, and the page a clicked notification asks for. */
export function LiveUpdates() {
  useLiveUpdates();
  const gateway = useGateway();
  useEffect(() => gateway.onNavigate((path) => router.history.push(path)), [gateway]);
  return null;
}
