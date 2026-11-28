import { useNavigate } from '@tanstack/react-router';
import { Search, TrendingDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ItemInspector } from '@/features/item';
import { ease } from '@/shared/ui/ease';
import { EmptyState } from '@/shared/ui/states/EmptyState';
import { ErrorState } from '@/shared/ui/states/ErrorState';

import { AddItemBar } from '../components/AddItemBar';
import { AddItemDialog } from '../components/AddItemDialog';
import { AttentionBanners } from '../components/AttentionBanners';
import { SummaryStats } from '../components/SummaryStats';
import { WatchCard } from '../components/WatchCard';
import { WatchFilters } from '../components/WatchFilters';
import { WatchTable } from '../components/WatchTable';
import { countByFilter, matchesFilter, sortForList, type Filter } from '../../domain/watchlist';
import { useItems } from '../../application/watchlist-queries';
import { watchlistStrings as s } from '../../strings';

function Toolbar({
  count,
  query,
  onQuery,
  filters,
}: {
  count?: number;
  query?: string;
  onQuery?: (value: string) => void;
  filters?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="mr-auto">
        <h1 className="text-[26px] leading-none font-medium tracking-tight">{s.title}</h1>
        {count !== undefined ? (
          <p className="text-sm text-muted-foreground">{s.count(count)}</p>
        ) : null}
      </div>
      {filters}
      {onQuery ? (
        <div className="relative w-full sm:w-56">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={query ?? ''}
            onChange={(e) => onQuery(e.target.value)}
            placeholder={s.searchPlaceholder}
            aria-label={s.searchPlaceholder}
            className="h-9 pl-9"
          />
        </div>
      ) : null}
      <AddItemDialog />
    </header>
  );
}

function Loading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4" aria-busy>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="min-h-64 flex-1 rounded-2xl" />
    </div>
  );
}

export function WatchlistPage() {
  const items = useItems();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string>();

  const open = (id: string) => void navigate({ to: '/item/$id', params: { id } });

  let body: React.ReactNode;
  let toolbar: React.ReactNode = <Toolbar />;

  if (items.isPending) {
    body = <Loading />;
  } else if (items.isError) {
    body = (
      <div className="tile">
        <ErrorState onRetry={() => void items.refetch()} />
      </div>
    );
  } else if (items.data.length === 0) {
    body = (
      <div className="tile">
        <EmptyState icon={TrendingDown} title={s.emptyTitle} description={s.emptyBody}>
          <AddItemBar autoFocus />
          <p className="mt-3 text-xs text-muted-foreground">{s.emptyExample}</p>
        </EmptyState>
      </div>
    );
  } else {
    const all = items.data;
    const needle = query.trim().toLowerCase();
    const visible = sortForList(
      all.filter(
        (i) => matchesFilter(i, filter) && (!needle || i.name.toLowerCase().includes(needle)),
      ),
    );
    // The selection follows the filter: if the picked row is gone, the first one takes over.
    const selected = visible.find((i) => i.id === picked) ?? visible[0];

    toolbar = (
      <Toolbar
        count={all.length}
        query={query}
        onQuery={setQuery}
        filters={<WatchFilters value={filter} counts={countByFilter(all)} onChange={setFilter} />}
      />
    );
    body = (
      <>
        <SummaryStats items={all} />
        <AttentionBanners items={all} />
        {visible.length === 0 ? (
          <p className="tile border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
            {s.filterEmpty}
          </p>
        ) : (
          <>
            <div className="hidden min-h-0 flex-1 gap-4 md:flex">
              <section className="flex min-w-0 flex-1 flex-col overflow-hidden tile">
                <WatchTable
                  items={visible}
                  selectedId={selected?.id}
                  onSelect={setPicked}
                  onOpen={open}
                />
              </section>
              {selected ? (
                <aside className="hidden w-[26rem] shrink-0 overflow-y-auto tile xl:block">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={selected.id}
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      transition={{ duration: 0.2, ease }}
                    >
                      <ItemInspector id={selected.id} />
                    </motion.div>
                  </AnimatePresence>
                </aside>
              ) : null}
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 md:hidden">
              {visible.map((item) => (
                <li key={item.id}>
                  <WatchCard item={item} />
                </li>
              ))}
            </ul>
          </>
        )}
      </>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 pb-24 md:overflow-hidden md:p-6">
      {toolbar}
      {body}
    </div>
  );
}
