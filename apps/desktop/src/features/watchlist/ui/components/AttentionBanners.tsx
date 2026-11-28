import { WifiOff } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useDiagnostics } from '@/features/settings';

import { watchlistStrings as s } from '../../strings';

/** The inline notice for being offline; blocked stores float in `StoreSnackbars`. */
export function AttentionBanners() {
  const { data: diagnostics } = useDiagnostics();
  if (!diagnostics || diagnostics.online) return null;
  return (
    <Alert className="shrink-0 px-4 py-3">
      <WifiOff className="text-status-warn" aria-hidden />
      <AlertTitle className="font-medium">{s.banners.offlineTitle}</AlertTitle>
      <AlertDescription>{s.banners.offlineBody}</AlertDescription>
    </Alert>
  );
}
