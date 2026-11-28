import { BellRing, Eye, TrendingDown, type LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { WatchItemSummary } from '@/domain';
import { CountUp } from '@/shared/ui/CountUp';
import { Rise, Stagger } from '@/shared/ui/motion';

import { summaryOf } from '../../domain/watchlist';
import { watchlistStrings as s } from '../../strings';

/** Decorative waves of the dark tile. */
function Waves() {
  return (
    <svg
      className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-2/3 w-full text-white/15"
      viewBox="0 0 300 120"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      aria-hidden
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M0 ${70 + i * 9} C 60 ${20 + i * 8}, 110 ${120 - i * 6}, 170 ${60 + i * 4} S 260 ${20 + i * 10}, 300 ${50 + i * 6}`}
          strokeWidth="1"
        />
      ))}
    </svg>
  );
}

function Stat({
  icon: Icon,
  label,
  unit,
  value,
  variant,
}: {
  icon: LucideIcon;
  label: string;
  unit: string;
  value: number;
  variant: 'ink' | 'down' | 'goal';
}) {
  const ink = variant === 'ink';
  return (
    <Rise className={cn('p-4 sm:p-5', ink ? 'tile-ink col-span-2 sm:col-span-1' : 'tile')}>
      {ink ? <Waves /> : null}
      <div className="flex items-start justify-between gap-2">
        <p className={cn('text-sm', ink ? 'text-white/70' : 'text-muted-foreground')}>{label}</p>
        <span
          className={cn(
            'inline-flex size-8 shrink-0 items-center justify-center rounded-full',
            ink && 'bg-white/10',
            variant === 'down' && 'bg-price-down-bg text-price-down',
            variant === 'goal' && 'bg-accent hatch text-goal',
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <p className="mt-4 flex items-baseline gap-1.5 sm:mt-8">
        <span
          className={cn(
            'text-4xl leading-none font-semibold tracking-tight tabular-nums sm:text-6xl',
            variant === 'down' && value > 0 && 'text-price-down',
            variant === 'goal' && value > 0 && 'text-goal',
          )}
        >
          <CountUp value={value} />
        </span>
        <span className={cn('text-sm', ink ? 'text-white/60' : 'text-muted-foreground')}>
          {unit}
        </span>
      </p>
    </Rise>
  );
}

export function SummaryStats({ items }: { items: WatchItemSummary[] }) {
  const summary = summaryOf(items);
  return (
    <Stagger className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      <Stat
        icon={Eye}
        label={s.stats.watching}
        unit={s.units.watching}
        value={summary.watching}
        variant="ink"
      />
      <Stat
        icon={TrendingDown}
        label={s.stats.dropped}
        unit={s.units.dropped}
        value={summary.droppedThisWeek}
        variant="down"
      />
      <Stat
        icon={BellRing}
        label={s.stats.onGoal}
        unit={s.units.onGoal}
        value={summary.onGoal}
        variant="goal"
      />
    </Stagger>
  );
}
