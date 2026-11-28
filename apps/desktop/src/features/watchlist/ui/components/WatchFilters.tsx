import { motion } from 'motion/react';

import { cn } from '@/lib/utils';

import { filters, type Filter } from '../../domain/watchlist';
import { watchlistStrings as s } from '../../strings';

type WatchFiltersProps = {
  value: Filter;
  counts: Record<Filter, number>;
  onChange: (filter: Filter) => void;
  /** Distinguishes the two copies (table header and phone list) so their underlines animate apart. */
  id: string;
};

/** Tabs with an underline that slides: one row, one baseline, counts in muted figures. */
export function WatchFilters({ value, counts, onChange, id }: WatchFiltersProps) {
  return (
    <div
      className="flex min-w-0 [scrollbar-width:none] items-stretch gap-1 overflow-x-auto [&::-webkit-scrollbar]:hidden"
      role="radiogroup"
      aria-label={s.filtersLabel}
    >
      {filters.map((filter) => {
        const active = value === filter;
        const alert = filter === 'attention' && counts.attention > 0;
        return (
          <button
            key={filter}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(filter)}
            className={cn(
              'relative flex h-12 shrink-0 items-center gap-2 px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
              active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {s.filters[filter]}
            <span
              className={cn(
                'text-xs tabular-nums',
                alert ? 'font-semibold text-status-bad' : 'text-muted-foreground',
              )}
            >
              {counts[filter]}
            </span>
            {active ? (
              <motion.span
                layoutId={`filter-underline-${id}`}
                className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
