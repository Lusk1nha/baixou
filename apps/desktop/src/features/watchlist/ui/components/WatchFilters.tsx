import { motion } from 'motion/react';

import { cn } from '@/lib/utils';

import { filters, type Filter } from '../../domain/watchlist';
import { watchlistStrings as s } from '../../strings';

type WatchFiltersProps = {
  value: Filter;
  counts: Record<Filter, number>;
  onChange: (filter: Filter) => void;
};

export function WatchFilters({ value, counts, onChange }: WatchFiltersProps) {
  return (
    <div
      className="inline-flex max-w-full flex-wrap gap-1 tile rounded-3xl p-1 sm:rounded-full"
      role="radiogroup"
      aria-label="Filtrar lista"
    >
      {filters.map((filter) => {
        const active = value === filter;
        const attention = filter === 'attention' && counts.attention > 0;
        return (
          <button
            key={filter}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(filter)}
            className={cn(
              'relative inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              active ? 'text-background' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active ? (
              <motion.span
                layoutId="filter-pill"
                className="absolute inset-0 rounded-full bg-foreground"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className="relative">{s.filters[filter]}</span>
            <span
              className={cn(
                'relative min-w-5 rounded-full px-1.5 text-xs tabular-nums',
                active ? 'bg-background/20' : 'bg-muted',
                attention && !active && 'bg-status-bad-bg text-status-bad',
              )}
            >
              {counts[filter]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
