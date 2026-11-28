import { BellRing, Eye, TrendingDown, type LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { WatchItemSummary } from '@/domain';

import { summaryOf } from '../../domain/watchlist';
import { watchlistStrings as s } from '../../strings';

function Stat({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  accent?: 'down' | 'goal';
}) {
  return (
    <div className="min-w-0 rounded-3xl border bg-card px-3 py-3 shadow-card sm:px-5 sm:py-4">
      <p className="flex items-start gap-1.5 text-xs leading-tight text-muted-foreground">
        <Icon className="mt-px hidden size-3.5 shrink-0 sm:block" aria-hidden />
        {label}
      </p>
      <p
        className={cn(
          'mt-1 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl',
          accent === 'down' && value > 0 && 'text-price-down',
          accent === 'goal' && value > 0 && 'text-goal',
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function SummaryStats({ items }: { items: WatchItemSummary[] }) {
  const summary = summaryOf(items);
  return (
    <div className="grid grid-cols-3 gap-3 sm:gap-4">
      <Stat icon={Eye} label={s.stats.watching} value={summary.watching} />
      <Stat
        icon={TrendingDown}
        label={s.stats.dropped}
        value={summary.droppedThisWeek}
        accent="down"
      />
      <Stat icon={BellRing} label={s.stats.onGoal} value={summary.onGoal} accent="goal" />
    </div>
  );
}
