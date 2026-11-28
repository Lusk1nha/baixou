import { TrendingDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { Rise, Stagger } from '@/shared/ui/motion';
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
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-36 rounded-[1.75rem]" />
        ))}
      </div>
      <Skeleton className="h-14 rounded-full" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-56 rounded-[1.75rem]" />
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
        <div className="tile">
          <ErrorState onRetry={() => void items.refetch()} />
        </div>
      </>
    );
  }

  if (items.data.length === 0) {
    return (
      <>
        <PageHeader title={s.title} description={s.description} />
        <div className="tile">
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
        <Stagger className="space-y-6">
          <Rise>
            <AddItemBar />
          </Rise>
          <Rise>
            <AttentionBanners items={items.data} />
          </Rise>
        </Stagger>
        <section className="space-y-4">
          <WatchFilters value={filter} counts={counts} onChange={setFilter} />
          {visible.length === 0 ? (
            <p className="rounded-3xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
              {s.filterEmpty}
            </p>
          ) : (
            <motion.ul layout className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <AnimatePresence initial={false}>
                {visible.map((item, i) => (
                  <motion.li
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{
                      duration: 0.4,
                      delay: Math.min(i, 8) * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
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
