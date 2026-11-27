import { BellRing, Eye, TrendingDown, type LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { WatchItemSummary } from '@/shared/gateway/types';

import { summaryOf } from '../domain/watchlist';
import { watchlistStrings as s } from '../strings';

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
    <div className="rounded-2xl border bg-card px-4 py-3 shadow-xs">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        {label}
      </p>
      <p
        className={cn(
          'mt-1 text-2xl font-semibold tracking-tight tabular-nums',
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
    <div className="grid grid-cols-3 gap-3">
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
