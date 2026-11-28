import { Target, Trophy } from 'lucide-react';

import { isLowestEver, isOnGoal, type WatchItemSummary } from '@/domain';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/shared/format/format';
import { strings } from '@/shared/i18n/strings';
import { healthView, toneClasses } from '@/shared/ui/health-view';

const chip =
  'inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap';

/**
 * The "Situação" cell: what the item needs from the person, as a chip. A problem is a tinted chip with its icon, a
 * goal reached is green, the lowest price ever is the brand colour, and a goal still ahead shows how close it is.
 */
export function Situation({ item }: { item: WatchItemSummary }) {
  if (item.health !== 'healthy') {
    const view = healthView(item.health);
    const Icon = view.icon;
    return (
      <span title={view.hint} className={cn(chip, toneClasses[view.tone])}>
        <Icon className="size-3 shrink-0" aria-hidden />
        <span className="truncate">{view.label}</span>
      </span>
    );
  }
  if (isOnGoal(item)) {
    return (
      <span className={cn(chip, 'bg-price-down-bg text-price-down')}>
        <Target className="size-3" aria-hidden />
        {strings.common.onGoal}
      </span>
    );
  }
  if (isLowestEver(item)) {
    return (
      <span className={cn(chip, 'bg-goal/15 text-goal')}>
        <Trophy className="size-3" aria-hidden />
        {strings.common.lowestEver}
      </span>
    );
  }
  if (item.target === null || item.price === null || item.price <= item.target) return null;
  const progress = Math.round((item.target / item.price) * 100);
  return (
    <div className="w-full min-w-0">
      <p className="truncate text-xs text-muted-foreground tabular-nums">
        {strings.common.goal(formatMoney(item.target))}
      </p>
      <div
        className="mt-1 h-1 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={strings.common.goal(formatMoney(item.target))}
      >
        <div className="h-full rounded-full bg-goal" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
