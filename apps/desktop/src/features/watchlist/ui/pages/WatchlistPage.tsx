import { useNavigate } from '@tanstack/react-router';
import { Search, TrendingDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { Input } from '@/components/ui/input';
import { useMediaQuery } from '@/shared/application/use-media-query';
import { Skeleton } from '@/components/ui/skeleton';
import { ItemInspector } from '@/features/item';
import { ease } from '@/shared/ui/ease';
import capivaraWaiting from '@/shared/ui/states/capivara-waiting.svg';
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

function Toolbar({ count, hideAdd }: { count?: number; hideAdd?: boolean }) {
  return (
    <header className="flex shrink-0 items-center gap-4">
      <div className="mr-auto">
        <h1 className="text-[26px] leading-none font-medium tracking-tight">{s.title}</h1>
        {count !== undefined ? (
          <p className="mt-1.5 text-sm text-muted-foreground">{s.count(count)}</p>
        ) : null}
      </div>
      {hideAdd ? null : <AddItemDialog />}
    </header>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-full sm:w-60">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={s.searchPlaceholder}
        aria-label={s.searchPlaceholder}
        className="h-9 pl-9 max-md:h-11"
      />
    </div>
  );
}

/** Same shape as the loaded screen: the strip, the table rows and the inspector. */
function Loading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4" aria-busy>
      <div className="grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-4 bg-card px-5 py-4">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-14" />
          </div>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="min-w-0 flex-1 divide-y overflow-hidden tile">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5">
              <Skeleton className="size-9 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/5" />
                <Skeleton className="h-3 w-1/5" />
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
        <div className="hidden w-[26rem] shrink-0 space-y-4 tile p-5 xl:block">
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function WatchlistPage() {
  const items = useItems();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string>();
  // The inspector only fits on wide windows; on narrower ones a click opens the item instead.
  const inspectorFits = useMediaQuery('(min-width: 1280px)');

  const open = (id: string) => void navigate({ to: '/item/$id', params: { id } });

  let body: React.ReactNode;
  let toolbar: React.ReactNode = <Toolbar />;

  if (items.isPending) {
    body = <Loading />;
  } else if (items.isError) {
    body = (
      <div className="flex min-h-0 flex-1 flex-col justify-center tile">
        <ErrorState onRetry={() => void items.refetch()} />
      </div>
    );
  } else if (items.data.length === 0) {
    toolbar = <Toolbar hideAdd />;
    body = (
      <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto tile">
        <EmptyState
          icon={TrendingDown}
          art={capivaraWaiting}
          title={s.emptyTitle}
          description={s.emptyBody}
        >
          <AddItemBar autoFocus />
          <p className="mt-3 text-xs text-muted-foreground">{s.emptyExample}</p>
        </EmptyState>
        <ol className="mx-auto mb-12 grid w-full max-w-3xl gap-3 px-6 sm:grid-cols-3">
          {s.steps.map((step, i) => (
            <li
              key={step}
              className="flex items-start gap-3 rounded-xl border p-4 text-left text-sm"
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-xs font-medium tabular-nums">
                {i + 1}
              </span>
              <span className="text-muted-foreground">{step}</span>
            </li>
          ))}
        </ol>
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

    const counts = countByFilter(all);
    toolbar = <Toolbar count={all.length} />;
    const filterBar = (id: string) => (
      <WatchFilters id={id} value={filter} counts={counts} onChange={setFilter} />
    );
    body = (
      <>
        <SummaryStats items={all} filter={filter} onSelect={setFilter} />
        <AttentionBanners items={all} />
        <div className="hidden min-h-0 flex-1 gap-4 md:flex">
          <section className="flex min-w-0 flex-1 flex-col overflow-hidden tile">
            <div className="flex items-center gap-3 border-b pr-3 pl-2">
              <div className="min-w-0 flex-1">{filterBar('table')}</div>
              <SearchField value={query} onChange={setQuery} />
            </div>
            {visible.length === 0 ? (
              <p className="px-4 py-16 text-center text-sm text-muted-foreground">
                {s.filterEmpty}
              </p>
            ) : (
              <WatchTable
                items={visible}
                selectedId={selected?.id}
                onSelect={(id) => (inspectorFits ? setPicked(id) : open(id))}
                onOpen={open}
              />
            )}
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
        <div className="space-y-3 md:hidden">
          <div className="tile px-1">{filterBar('phone')}</div>
          <SearchField value={query} onChange={setQuery} />
          {visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{s.filterEmpty}</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {visible.map((item) => (
                <li key={item.id}>
                  <WatchCard item={item} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 pb-28 md:overflow-hidden md:p-6">
      {toolbar}
      {body}
    </div>
  );
}
