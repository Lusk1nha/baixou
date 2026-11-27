import { ShieldAlert, WifiOff } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { useDiagnostics, useStoreAction, useStores } from '@/features/settings';
import type { WatchItemSummary } from '@/shared/gateway/types';

import { watchlistStrings as s } from '../strings';

/** One banner per blocked store instead of N item errors, and one for being offline. */
export function AttentionBanners({ items }: { items: WatchItemSummary[] }) {
  const { data: stores } = useStores();
  const { data: diagnostics } = useDiagnostics();
  const storeAction = useStoreAction();

  const blocked = (stores ?? []).filter((store) => store.state === 'blocked');

  return (
    <>
      {diagnostics && !diagnostics.online ? (
        <div className="flex items-start gap-3 rounded-2xl border border-status-warn/30 bg-status-warn-bg px-4 py-3 text-status-warn">
          <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="text-sm">
            <p className="font-medium">{s.banners.offlineTitle}</p>
            <p className="opacity-90">{s.banners.offlineBody}</p>
          </div>
        </div>
      ) : null}
      {blocked.map((store) => {
        const affected = items.filter(
          (i) => i.host === store.host && i.health === 'blocked',
        ).length;
        return (
          <div
            key={store.host}
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-status-warn/30 bg-status-warn-bg px-4 py-3 text-status-warn"
          >
            <ShieldAlert className="size-4 shrink-0" aria-hidden />
            <div className="min-w-56 flex-1 text-sm">
              <p className="font-medium">{s.banners.storeTitle(store.store)}</p>
              <p className="opacity-90">{s.banners.storeBody(Math.max(affected, 1))}</p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="border-status-warn/30 bg-transparent text-status-warn hover:bg-status-warn/10 hover:text-status-warn"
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
                className="bg-status-warn text-background hover:bg-status-warn/90"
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
          </div>
        );
      })}
    </>
  );
}
