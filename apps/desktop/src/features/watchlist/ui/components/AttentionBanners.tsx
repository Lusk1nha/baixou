import { ShieldAlert, WifiOff } from 'lucide-react';
import { toast } from 'sonner';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useDiagnostics, useStoreAction, useStores } from '@/features/settings';
import type { WatchItemSummary } from '@/domain';

import { watchlistStrings as s } from '../../strings';

/** One banner per blocked store instead of N item errors, and one for being offline. */
export function AttentionBanners({ items }: { items: WatchItemSummary[] }) {
  const { data: stores } = useStores();
  const { data: diagnostics } = useDiagnostics();
  const storeAction = useStoreAction();

  const blocked = (stores ?? []).filter((store) => store.state === 'blocked');

  return (
    <>
      {diagnostics && !diagnostics.online ? (
        <Alert className="shrink-0 px-4 py-3">
          <WifiOff className="text-status-warn" aria-hidden />
          <AlertTitle className="font-medium">{s.banners.offlineTitle}</AlertTitle>
          <AlertDescription>{s.banners.offlineBody}</AlertDescription>
        </Alert>
      ) : null}
      {blocked.map((store) => {
        const affected = items.filter(
          (i) => i.host === store.host && i.health === 'blocked',
        ).length;
        return (
          <Alert key={store.host} className="shrink-0 px-4 py-3">
            <ShieldAlert className="text-status-warn" aria-hidden />
            <AlertTitle className="font-medium">{s.banners.storeTitle(store.store)}</AlertTitle>
            <AlertDescription>{s.banners.storeBody(Math.max(affected, 1))}</AlertDescription>
            <div className="col-start-2 mt-2 flex flex-wrap gap-2">
              <Button
                size="sm"
                className="max-md:h-11 max-md:px-4"
                variant="outline"
                onClick={() =>
                  storeAction.mutate(
                    { host: store.host, action: 'pause' },
                    {
                      onSuccess: () => toast(s.banners.storePaused(store.store)),
                    },
                  )
                }
              >
                {s.banners.pauseStore}
              </Button>
              <Button
                size="sm"
                className="max-md:h-11 max-md:px-4"
                onClick={() =>
                  storeAction.mutate(
                    { host: store.host, action: 'retry' },
                    {
                      onSuccess: () => toast(s.banners.retrying),
                    },
                  )
                }
              >
                {s.banners.tryBrowser}
              </Button>
            </div>
          </Alert>
        );
      })}
    </>
  );
}
