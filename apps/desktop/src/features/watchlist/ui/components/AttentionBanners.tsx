import { ShieldAlert, WifiOff } from 'lucide-react';
import { toast } from 'sonner';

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
        <div className="flex shrink-0 items-start gap-3 tile !rounded-xl px-4 py-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-status-warn-bg text-status-warn">
            <WifiOff className="size-4" aria-hidden />
          </span>
          <div className="text-sm">
            <p className="font-medium">{s.banners.offlineTitle}</p>
            <p className="text-muted-foreground">{s.banners.offlineBody}</p>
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
            className="flex shrink-0 flex-wrap items-center gap-3 tile !rounded-xl px-4 py-3"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-status-warn-bg text-status-warn">
              <ShieldAlert className="size-4" aria-hidden />
            </span>
            <div className="min-w-56 flex-1 text-sm">
              <p className="font-medium">{s.banners.storeTitle(store.store)}</p>
              <p className="text-muted-foreground">{s.banners.storeBody(Math.max(affected, 1))}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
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
