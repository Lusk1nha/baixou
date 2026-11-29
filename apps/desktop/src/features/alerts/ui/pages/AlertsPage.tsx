import { BellRing, CheckCheck, FilterX } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/shared/ui/PageHeader';
import { EmptyState } from '@/shared/ui/states/EmptyState';
import { ErrorState } from '@/shared/ui/states/ErrorState';

import {
  countByAlertFilter,
  groupByDay,
  matchesAlertFilter,
  type AlertFilter,
} from '../../domain/alerts';
import { useAlerts, useMarkAlertsSeen } from '../../application/alerts-queries';
import { alertsStrings as s } from '../../strings';
import { AlertCard } from '../components/AlertCard';
import { AlertFilters } from '../components/AlertFilters';

/** Same shape as the loaded screen: the chips and a few cards. */
function Loading() {
  return (
    <div className="space-y-4" aria-busy>
      <div className="flex gap-2">
        {[20, 28, 20, 20].map((w, i) => (
          <Skeleton key={i} className="h-9 rounded-full" style={{ width: `${w * 4}px` }} />
        ))}
      </div>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-28 rounded-2xl" />
      ))}
    </div>
  );
}

export function AlertsPage() {
  const alerts = useAlerts();
  const markSeen = useMarkAlertsSeen();
  const [filter, setFilter] = useState<AlertFilter>('all');

  const all = alerts.data;
  const counts = countByAlertFilter(all ?? []);
  const unseen = counts.unseen;

  return (
    <>
      <PageHeader
        title={s.title}
        description={s.description}
        actions={
          unseen > 0 ? (
            <Button
              variant="outline"
              onClick={() => markSeen.mutate()}
              disabled={markSeen.isPending}
            >
              <CheckCheck />
              {s.markAllSeen}
            </Button>
          ) : null
        }
      />
      {alerts.isPending ? (
        <Loading />
      ) : alerts.isError ? (
        <div className="tile">
          <ErrorState onRetry={() => void alerts.refetch()} />
        </div>
      ) : all && all.length === 0 ? (
        <div className="tile">
          <EmptyState icon={BellRing} title={s.emptyTitle} description={s.emptyBody} />
        </div>
      ) : (
        all && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <AlertFilters value={filter} counts={counts} onChange={setFilter} />
              <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                {unseen > 0 ? (
                  <>
                    <span className="relative flex size-2">
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60 [animation-iteration-count:3] motion-reduce:animate-none" />
                      <span className="relative inline-flex size-2 rounded-full bg-primary" />
                    </span>
                    {s.newCount(unseen)}
                  </>
                ) : (
                  s.allRead
                )}
              </p>
            </div>
            {(() => {
              const visible = all.filter((a) => matchesAlertFilter(a, filter));
              if (visible.length === 0) {
                return (
                  <div className="flex flex-col items-center gap-3 tile px-6 py-14 text-center">
                    <FilterX className="size-6 text-muted-foreground" aria-hidden />
                    <p className="text-sm text-muted-foreground">{s.filterEmpty}</p>
                    <Button variant="outline" size="sm" onClick={() => setFilter('all')}>
                      {s.showAll}
                    </Button>
                  </div>
                );
              }
              let index = 0;
              return groupByDay(visible).map((group) => (
                <section key={group.key} aria-label={s.groups[group.key]}>
                  <h2 className="mb-2.5 flex items-center gap-3 px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    {s.groups[group.key]}
                    <span className="h-px flex-1 bg-border" aria-hidden />
                    <span className="tabular-nums">{group.alerts.length}</span>
                  </h2>
                  <motion.ul layout className="space-y-2.5">
                    <AnimatePresence initial>
                      {group.alerts.map((alert) => (
                        <AlertCard key={alert.id} alert={alert} index={index++} />
                      ))}
                    </AnimatePresence>
                  </motion.ul>
                </section>
              ));
            })()}
          </div>
        )
      )}
    </>
  );
}
