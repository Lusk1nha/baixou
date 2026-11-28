import { motion } from 'motion/react';

import { cn } from '@/lib/utils';

import { alertFilters, type AlertFilter } from '../../domain/alerts';
import { alertsStrings as s } from '../../strings';

/** Filters as chips: the one picked is filled (and the fill slides to the next); empty kinds are not offered. */
export function AlertFilters({
  value,
  counts,
  onChange,
}: {
  value: AlertFilter;
  counts: Record<AlertFilter, number>;
  onChange: (filter: AlertFilter) => void;
}) {
  return (
    <div
      className="flex min-w-0 [scrollbar-width:none] gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
      role="radiogroup"
      aria-label={s.filtersLabel}
    >
      {alertFilters
        .filter((f) => f === 'all' || f === 'unseen' || counts[f] > 0 || f === value)
        .map((filter) => {
          const active = value === filter;
          return (
            <button
              key={filter}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(filter)}
              className={cn(
                'relative flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-11',
                active
                  ? 'border-transparent text-background'
                  : 'text-muted-foreground hover:border-foreground/25 hover:text-foreground',
              )}
            >
              {active ? (
                <motion.span
                  layoutId="alert-filter"
                  className="absolute inset-0 rounded-full bg-foreground"
                  transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                />
              ) : null}
              <span className="relative">{s.filters[filter]}</span>
              <span
                className={cn(
                  'relative min-w-5 rounded-full px-1.5 text-center text-xs leading-5 tabular-nums',
                  active ? 'bg-background/20' : 'bg-muted',
                  filter === 'unseen' &&
                    counts.unseen > 0 &&
                    !active &&
                    'bg-primary/20 text-foreground',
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
