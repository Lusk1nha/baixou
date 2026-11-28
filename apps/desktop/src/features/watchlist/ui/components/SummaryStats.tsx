import { BellRing, Eye, ShieldAlert, TrendingDown, type LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { WatchItemSummary } from '@/domain';
import { CountUp } from '@/shared/ui/CountUp';
import { Rise, Stagger } from '@/shared/ui/motion';

import { countByFilter, summaryOf, type Filter } from '../../domain/watchlist';
import { watchlistStrings as s } from '../../strings';

function Stat({
  icon: Icon,
  label,
  unit,
  value,
  tone,
  filter,
  active,
  onSelect,
}: {
  icon: LucideIcon;
  label: string;
  unit: string;
  value: number;
  /** Classes of the icon chip when there is something to show; a quiet chip otherwise. */
  tone: string;
  filter: Filter;
  active: boolean;
  onSelect: (filter: Filter) => void;
}) {
  return (
    <Rise className="max-md:w-44 max-md:shrink-0 max-md:snap-start">
      <button
        type="button"
        aria-pressed={active}
        onClick={() => onSelect(filter)}
        className={cn(
          'group flex h-full w-full flex-col gap-4 tile p-4 text-left transition-colors outline-none hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50',
          active && 'border-foreground/40 bg-muted/40',
        )}
      >
        <span className="flex items-center gap-2.5">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl',
              value > 0 ? tone : 'bg-muted text-muted-foreground',
            )}
          >
            <Icon className="size-[18px]" aria-hidden />
          </span>
          <span className="text-[13px] leading-tight text-muted-foreground">{label}</span>
        </span>
        <span className="flex items-baseline gap-1.5">
          <span className="text-4xl leading-none font-bold tracking-tight tabular-nums">
            <CountUp value={value} />
          </span>
          <span className="text-sm text-muted-foreground">{unit}</span>
        </span>
      </button>
    </Rise>
  );
}

/** Four cards that double as shortcuts: pressing one filters the list below to that group. */
export function SummaryStats({
  items,
  filter,
  onSelect,
}: {
  items: WatchItemSummary[];
  filter: Filter;
  onSelect: (filter: Filter) => void;
}) {
  const summary = summaryOf(items);
  const attention = countByFilter(items).attention;
  const common = { onSelect };
  return (
    <Stagger className="-mx-4 flex shrink-0 snap-x scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
      <Stat
        {...common}
        icon={Eye}
        label={s.stats.watching}
        unit={s.units.watching}
        value={summary.watching}
        tone="bg-muted text-foreground"
        filter="all"
        active={filter === 'all'}
      />
      <Stat
        {...common}
        icon={TrendingDown}
        label={s.stats.dropped}
        unit={s.units.dropped}
        value={summary.droppedThisWeek}
        tone="bg-price-down-bg text-price-down"
        filter="dropping"
        active={filter === 'dropping'}
      />
      <Stat
        {...common}
        icon={BellRing}
        label={s.stats.onGoal}
        unit={s.units.onGoal}
        value={summary.onGoal}
        tone="bg-accent text-goal"
        filter="goal"
        active={filter === 'goal'}
      />
      <Stat
        {...common}
        icon={ShieldAlert}
        label={s.attentionLabel}
        unit={s.attentionUnit}
        value={attention}
        tone="bg-status-bad-bg text-status-bad"
        filter="attention"
        active={filter === 'attention'}
      />
    </Stagger>
  );
}
