import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { keys } from './query-keys';
import { useGateway } from './use-gateway';

const DAY_MS = 24 * 60 * 60 * 1000;
const DISMISSED_KEY = 'baixou.update-dismissed';

function dismissedVersion(): string | null {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null; // storage can be unavailable; the notice just shows again
  }
}

/**
 * The newer release, asked once a day. `update` is null when there is none, when it was dismissed ("Depois", per
 * version, so the next release shows again) or when GitHub could not be reached (never an error on screen).
 * `install` updates in place where the install can (AppImage, Windows) and restarts the app; `percent` is the
 * download progress while it runs (null: size unknown). A failed install shows a toast and leaves `download`.
 */
export function useUpdateNotice() {
  const gateway = useGateway();
  const [dismissed, setDismissed] = useState(dismissedVersion);
  const [percent, setPercent] = useState<number | null>(0);
  const { data } = useQuery({
    queryKey: keys.update,
    queryFn: () => gateway.checkUpdate(),
    staleTime: DAY_MS,
    refetchInterval: DAY_MS,
    retry: false,
  });
  const installer = useMutation({
    mutationFn: () => {
      setPercent(0);
      return gateway.installUpdate(setPercent);
    },
  });
  return {
    update: data && data.latest !== dismissed ? data : null,
    download: () => void gateway.openUpdatePage(),
    install: () => installer.mutate(),
    installing: installer.isPending,
    percent,
    dismiss: () => {
      if (!data) return;
      try {
        localStorage.setItem(DISMISSED_KEY, data.latest);
      } catch {
        // nothing to remember it with
      }
      setDismissed(data.latest);
    },
  };
}
