import { useLiveUpdates } from '@/shared/application/use-live-updates';

/** Mounts the one backend-events subscription for the whole app. */
export function LiveUpdates() {
  useLiveUpdates();
  return null;
}
