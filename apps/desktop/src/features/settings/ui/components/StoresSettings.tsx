import { Store } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/shared/ui/states/ErrorState';
import { cn } from '@/lib/utils';
import { toneClasses, type Tone } from '@/shared/ui/health-view';
import { formatPercent } from '@/shared/format/format';
import type { StoreHealth } from '@/domain';

import { useStoreAction, useStores } from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';
import { SettingsSection } from './SettingRow';

const stateTone: Record<StoreHealth['state'], Tone> = { ok: 'ok', blocked: 'bad', paused: 'idle' };

export function StoresSettings() {
  const stores = useStores();
  const action = useStoreAction();

  return (
    <SettingsSection title={s.stores.title} description={s.stores.body} icon={Store}>
      {stores.isPending ? (
        <div className="space-y-2 py-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : stores.isError ? (
        <ErrorState onRetry={() => void stores.refetch()} />
      ) : stores.data.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">{s.stores.empty}</p>
      ) : (
        stores.data.map((store) => (
          <div key={store.host} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                {store.store}
                <span
                  className={cn(
                    'rounded-full px-2 text-[11px] leading-5 font-medium',
                    toneClasses[stateTone[store.state]],
                  )}
                >
                  {s.stores.state[store.state]}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {s.stores.items(store.items)} · {s.stores.rung[store.rung]} ·{' '}
                {s.stores.success(formatPercent(store.successRate))}
              </p>
              <div className="mt-2 h-1.5 w-full max-w-60 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    'h-full rounded-full',
                    store.state === 'blocked' || store.successRate <= 0.5
                      ? 'bg-status-bad'
                      : store.successRate > 0.8
                        ? 'bg-status-ok'
                        : 'bg-status-warn',
                  )}
                  style={{ width: `${Math.round(store.successRate * 100)}%` }}
                />
              </div>
            </div>
            {store.state !== 'paused' ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  action.mutate(
                    { host: store.host, action: 'pause' },
                    { onSuccess: () => toast(s.stores.paused(store.store)) },
                  )
                }
              >
                {s.stores.pause}
              </Button>
            ) : null}
          </div>
        ))
      )}
    </SettingsSection>
  );
}
