import { Link } from '@tanstack/react-router';

import { ItemActionsMenu } from '@/features/item';
import { cn } from '@/lib/utils';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { PriceDelta } from '@/shared/ui/PriceDelta';
import { ProductImage } from '@/shared/ui/ProductImage';
import { Sparkline } from '@/shared/ui/Sparkline';
import { formatMoney, formatRelative } from '@/shared/format/format';
import { isLowestEver, isOnGoal, trendOf, type WatchItemSummary } from '@/domain';
import { strings } from '@/shared/i18n/strings';

function GoalBadge({ item }: { item: WatchItemSummary }) {
  if (item.health !== 'healthy') return <HealthBadge health={item.health} />;
  if (isOnGoal(item)) {
    return (
      <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-price-down-bg px-2 text-[11px] font-medium whitespace-nowrap text-price-down">
        {strings.common.onGoal}
      </span>
    );
  }
  if (isLowestEver(item)) {
    return (
      <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-accent px-2 text-[11px] font-medium whitespace-nowrap text-accent-foreground">
        {strings.common.lowestEver}
      </span>
    );
  }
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

  return (
    <article
      className={cn(
        'group relative flex h-full flex-col gap-3 rounded-3xl border bg-card p-4 shadow-card transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        onGoal && 'border-price-down/40 hover:border-price-down/60',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ProductImage category={item.category} className="size-8 rounded-xl" />
          <span className="truncate text-xs text-muted-foreground">{item.store}</span>
        </div>
        <div className="relative z-10 -mr-1">
          <ItemActionsMenu item={item} />
        </div>
      </div>
      <Link
        to="/item/$id"
        params={{ id: item.id }}
        className="line-clamp-2 min-h-10 leading-5 font-medium text-balance outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
      >
        {item.name}
      </Link>
      <Sparkline points={item.sparkline} trend={fresh ? trendOf(item) : 'flat'} fluid />
      <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
        <div>
          {item.price === null ? (
            <p className="text-sm text-muted-foreground">{strings.common.noPrice}</p>
          ) : (
            <p
              className={cn(
                'text-2xl font-semibold tracking-tight tabular-nums',
                !fresh && 'text-muted-foreground',
              )}
            >
              {formatMoney(item.price)}
            </p>
          )}
          {fresh ? (
            <PriceDelta
              current={item.price}
              before={item.previousPrice}
              flatLabel={strings.common.noChange}
            />
          ) : item.lastSeenAt ? (
            <p className="text-xs text-muted-foreground">
              {strings.common.seenAgo(formatRelative(item.lastSeenAt))}
            </p>
          ) : null}
        </div>
        <GoalBadge item={item} />
      </div>
    </article>
  );
}
