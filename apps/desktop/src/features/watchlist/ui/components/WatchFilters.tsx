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
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Filtrar lista">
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
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              active
                ? 'border-foreground bg-foreground text-background'
                : 'bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            {s.filters[filter]}
            <span
              className={cn(
                'min-w-5 rounded-full px-1.5 text-xs tabular-nums',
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
