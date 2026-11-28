import { Link } from '@tanstack/react-router';

import { ItemActionsMenu, useItemActions } from '@/features/item';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { PriceDelta } from '@/shared/ui/PriceDelta';
import { ProductImage } from '@/shared/ui/ProductImage';
import { Sparkline } from '@/shared/ui/Sparkline';
import { formatMoney, formatRelative } from '@/shared/format/format';
import { isLowestEver, isOnGoal, priceChange, trendOf, type WatchItemSummary } from '@/domain';
import { strings } from '@/shared/i18n/strings';

import { watchlistStrings as s } from '../../strings';

export function GoalBadge({ item }: { item: WatchItemSummary }) {
  if (item.health !== 'healthy') return <HealthBadge health={item.health} />;
  const mark = (dot: string, label: string) => (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap text-foreground/80">
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />
      {label}
    </span>
  );
  if (isOnGoal(item)) return mark('bg-price-down', strings.common.onGoal);
  if (isLowestEver(item)) return mark('bg-primary', strings.common.lowestEver);
  if (item.target === null) return null;
  return (
    <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
      {strings.common.goal(formatMoney(item.target))}
    </span>
  );
}

export function WatchCard({ item }: { item: WatchItemSummary }) {
  const fresh = item.health === 'healthy';
  const onGoal = isOnGoal(item);
  const actions = useItemActions();
  const checking = actions.checking === item.id;
  const change = fresh ? priceChange(item.price, item.previousPrice) : null;
  const dropped = change !== null && change.amount < 0;
  // How far the price is from the goal: the bar fills as it gets closer.
  const toGoal =
    fresh && item.price !== null && item.target !== null && item.price > item.target
      ? { missing: item.price - item.target, progress: item.target / item.price }
      : null;

  return (
    <article
      className={cn(
        'group relative flex h-full flex-col gap-3 tile p-4 transition-colors duration-200 hover:border-foreground/25 motion-reduce:transition-none',
        onGoal && 'border-price-down/50 bg-price-down-bg/40',
      )}
    >
      <div className="flex items-start gap-3">
        <ProductImage
          category={item.category}
          imageId={item.hasImage ? item.id : null}
          className="size-11 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <Link
            to="/item/$id"
            params={{ id: item.id }}
            className="line-clamp-2 leading-5 font-semibold text-balance outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
          >
            {item.name}
          </Link>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {item.offerCount > 1 ? s.storeIn(item.store, item.offerCount) : item.store}
          </p>
        </div>
        <div className="relative z-10 -mt-1 -mr-1.5">
          <ItemActionsMenu item={item} />
        </div>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {item.price === null ? (
            <p className="text-sm text-muted-foreground">{strings.common.noPrice}</p>
          ) : (
            <p
              className={cn(
                'text-2xl leading-none font-bold tracking-tight tabular-nums',
                !fresh && 'text-muted-foreground',
              )}
            >
              {formatMoney(item.price)}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            {dropped || (change !== null && change.amount > 0) ? (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5',
                  dropped ? 'bg-price-down-bg' : 'bg-price-up-bg',
                )}
              >
                <PriceDelta current={item.price} before={item.previousPrice} />
              </span>
            ) : fresh ? (
              <span className="text-xs text-muted-foreground">{strings.common.noChange}</span>
            ) : item.lastSeenAt ? (
              <span className="text-xs text-muted-foreground">
                {strings.common.seenAgo(formatRelative(item.lastSeenAt))}
              </span>
            ) : null}
            {toGoal ? null : <GoalBadge item={item} />}
          </div>
        </div>
        <Sparkline points={item.sparkline} trend={fresh ? trendOf(item) : 'flat'} />
      </div>

      {toGoal ? (
        <div className="space-y-1.5">
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={Math.round(toGoal.progress * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={s.toGoal(formatMoney(toGoal.missing), formatMoney(item.target ?? 0))}
          >
            <div
              className="h-full rounded-full bg-goal"
              style={{ width: `${Math.round(toGoal.progress * 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {s.toGoal(formatMoney(toGoal.missing), formatMoney(item.target ?? 0))}
          </p>
        </div>
      ) : null}

      <Button
        variant="secondary"
        className="relative z-10 mt-auto h-11 w-full gap-2"
        disabled={checking}
        onClick={() => actions.checkNow(item)}
      >
        <RefreshCw className={cn('size-4', checking && 'animate-spin')} aria-hidden />
        {checking ? strings.common.checking : strings.common.checkNow}
      </Button>
    </article>
  );
}
