import { useEffect, useState } from 'react';

import { copiedProductLink } from '../domain/watchlist';

/**
 * The product link on the clipboard, looked at when the window gets focus (the person just copied it in the
 * browser). A refusal from the system is silent: the "Colar" button still works. `dismiss` hides it until the
 * clipboard holds something else.
 */
export function useCopiedLink(enabled: boolean) {
  const [link, setLink] = useState<{ url: string; host: string } | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const look = () => {
      // No clipboard API (an insecure context, some webviews) or a refusal: no suggestion, the button still works.
      if (!navigator.clipboard?.readText) return;
      void navigator.clipboard
        .readText()
        .then((text) => setLink(copiedProductLink(text)))
        .catch(() => setLink(null));
    };
    look();
    window.addEventListener('focus', look);
    return () => window.removeEventListener('focus', look);
  }, [enabled]);

  const shown = link && link.url !== dismissed ? link : null;
  return { link: shown, dismiss: () => setDismissed(link?.url ?? null) };
}
