import { TrendingDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/shared/ui/PageHeader';
import { EmptyState } from '@/shared/ui/states/EmptyState';
import { ErrorState } from '@/shared/ui/states/ErrorState';

import { AddItemBar } from '../components/AddItemBar';
import { AttentionBanners } from '../components/AttentionBanners';
import { SummaryStats } from '../components/SummaryStats';
import { WatchFilters } from '../components/WatchFilters';
import { WatchCard } from '../components/WatchCard';
import { countByFilter, matchesFilter, sortForList, type Filter } from '../../domain/watchlist';
import { useItems } from '../../application/watchlist-queries';
import { watchlistStrings as s } from '../../strings';

function WatchlistSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[74px] rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-14 rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-52 rounded-3xl" />
        ))}
      </div>
    </div>
  );
}

export function WatchlistPage() {
  const items = useItems();
  const [filter, setFilter] = useState<Filter>('all');

  if (items.isPending) {
    return (
      <>
        <PageHeader title={s.title} description={s.description} />
        <WatchlistSkeleton />
      </>
    );
  }

  if (items.isError) {
    return (
      <>
        <PageHeader title={s.title} description={s.description} />
        <div className="rounded-3xl border bg-card">
          <ErrorState onRetry={() => void items.refetch()} />
        </div>
      </>
    );
  }

  if (items.data.length === 0) {
    return (
      <>
        <PageHeader title={s.title} description={s.description} />
        <div className="rounded-3xl border bg-card shadow-card">
          <EmptyState icon={TrendingDown} title={s.emptyTitle} description={s.emptyBody}>
            <AddItemBar autoFocus />
            <p className="mt-3 text-xs text-muted-foreground">{s.emptyExample}</p>
          </EmptyState>
        </div>
      </>
    );
  }

  const counts = countByFilter(items.data);
  const visible = sortForList(items.data.filter((i) => matchesFilter(i, filter)));

  return (
    <>
      <PageHeader title={s.title} description={s.description} />
      <div className="space-y-6">
        <SummaryStats items={items.data} />
        <AddItemBar />
        <AttentionBanners items={items.data} />
        <section className="space-y-3">
          <WatchFilters value={filter} counts={counts} onChange={setFilter} />
          {visible.length === 0 ? (
            <p className="rounded-3xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
              {s.filterEmpty}
            </p>
          ) : (
            <motion.ul layout className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <AnimatePresence initial={false}>
                {visible.map((item) => (
                  <motion.li
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.18 }}
                  >
                    <WatchCard item={item} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </motion.ul>
          )}
        </section>
      </div>
    </>
  );
}
