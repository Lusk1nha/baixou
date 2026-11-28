import { BellRing, Eye, ShieldAlert, TrendingDown, type LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { WatchItemSummary } from '@/domain';
import { CountUp } from '@/shared/ui/CountUp';
import { Rise, Stagger } from '@/shared/ui/motion';

import { countByFilter, summaryOf } from '../../domain/watchlist';
import { watchlistStrings as s } from '../../strings';

type Variant = 'solid' | 'ink' | 'glass' | 'alert';

const surface: Record<Variant, string> = {
  solid:
    'relative overflow-hidden rounded-2xl bg-primary text-primary-foreground shadow-[0_18px_40px_-20px_var(--primary)]',
  ink: 'tile-ink !rounded-2xl',
  glass: 'tile !rounded-2xl',
  alert: 'tile !rounded-2xl',
};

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
  variant: Variant;
}) {
  const onColor = variant === 'solid' || variant === 'ink';
  return (
    <Rise className={cn('p-4', surface[variant])}>
      {variant === 'solid' ? (
        <span
          className="pointer-events-none absolute -right-6 -bottom-6 size-28 rounded-full hatch text-white/20"
          aria-hidden
        />
      ) : null}
      <div className="relative flex items-center justify-between gap-2">
        <p className={cn('text-[13px]', onColor ? 'opacity-75' : 'text-muted-foreground')}>
          {label}
        </p>
        <Icon className={cn('size-4', !onColor && 'text-muted-foreground')} aria-hidden />
      </div>
      <p className="relative mt-3 flex items-baseline gap-1.5">
        <span
          className={cn(
            'text-3xl leading-none font-semibold tracking-tight tabular-nums',
            variant === 'alert' && value > 0 && 'text-status-bad',
          )}
        >
          <CountUp value={value} />
        </span>
        <span className={cn('text-xs', onColor ? 'opacity-70' : 'text-muted-foreground')}>
          {unit}
        </span>
      </p>
    </Rise>
  );
}

export function SummaryStats({ items }: { items: WatchItemSummary[] }) {
  const summary = summaryOf(items);
  const attention = countByFilter(items).attention;
  return (
    <Stagger className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat
        icon={Eye}
        label={s.stats.watching}
        unit={s.units.watching}
        value={summary.watching}
        variant="solid"
      />
      <Stat
        icon={TrendingDown}
        label={s.stats.dropped}
        unit={s.units.dropped}
        value={summary.droppedThisWeek}
        variant="ink"
      />
      <Stat
        icon={BellRing}
        label={s.stats.onGoal}
        unit={s.units.onGoal}
        value={summary.onGoal}
        variant="glass"
      />
      <Stat
        icon={ShieldAlert}
        label={s.attentionLabel}
        unit={s.attentionUnit}
        value={attention}
        variant="alert"
      />
    </Stagger>
  );
}
