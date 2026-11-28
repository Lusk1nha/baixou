import { BellRing, Eye, ShieldAlert, TrendingDown, type LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { WatchItemSummary } from '@/domain';
import { CountUp } from '@/shared/ui/CountUp';
import { Rise, Stagger } from '@/shared/ui/motion';

import { countByFilter, summaryOf } from '../../domain/watchlist';
import { watchlistStrings as s } from '../../strings';

function Stat({
  icon: Icon,
  label,
  unit,
  value,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  unit: string;
  value: number;
  tone?: string;
}) {
  return (
    <Rise className="bg-card px-4 py-3 max-md:min-w-36 max-md:shrink-0 max-md:snap-start md:px-5 md:py-4">
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <p className="text-[13px]">{label}</p>
        <Icon className="size-4" aria-hidden />
      </div>
      <p className="mt-2 flex items-baseline gap-1.5 md:mt-3">
        <span
          className={cn(
            'text-2xl leading-none font-medium tracking-tight tabular-nums md:text-3xl',
            value > 0 && tone,
          )}
        >
          <CountUp value={value} />
        </span>
        <span className="text-xs text-muted-foreground">{unit}</span>
      </p>
    </Rise>
  );
}

/** One bordered strip, four cells split by hairlines: the numbers read as a row, not as four cards. */
export function SummaryStats({ items }: { items: WatchItemSummary[] }) {
  const summary = summaryOf(items);
  const attention = countByFilter(items).attention;
  return (
    <Stagger className="flex shrink-0 snap-x [scrollbar-width:none] gap-px overflow-x-auto rounded-2xl border bg-border md:grid md:grid-cols-2 md:overflow-hidden lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
      <Stat icon={Eye} label={s.stats.watching} unit={s.units.watching} value={summary.watching} />
      <Stat
        icon={TrendingDown}
        label={s.stats.dropped}
        unit={s.units.dropped}
        value={summary.droppedThisWeek}
        tone="text-price-down"
      />
      <Stat
        icon={BellRing}
        label={s.stats.onGoal}
        unit={s.units.onGoal}
        value={summary.onGoal}
        tone="text-goal"
      />
      <Stat
        icon={ShieldAlert}
        label={s.attentionLabel}
        unit={s.attentionUnit}
        value={attention}
        tone="text-status-bad"
      />
    </Stagger>
  );
}
