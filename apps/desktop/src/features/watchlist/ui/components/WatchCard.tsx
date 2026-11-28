import { Link } from '@tanstack/react-router';

import { ItemActionsMenu } from '@/features/item';
import { cn } from '@/lib/utils';
import { ArrowCircle } from '@/shared/ui/ArrowButton';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { PriceDelta } from '@/shared/ui/PriceDelta';
import { ProductImage } from '@/shared/ui/ProductImage';
import { Sparkline } from '@/shared/ui/Sparkline';
import { formatMoney, formatRelative } from '@/shared/format/format';
import { isLowestEver, isOnGoal, trendOf, type WatchItemSummary } from '@/domain';
import { strings } from '@/shared/i18n/strings';

export function GoalBadge({ item }: { item: WatchItemSummary }) {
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
        'group relative flex h-full flex-col gap-3 tile p-4 transition-[transform,border-color,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_0_0_1px_var(--primary),0_28px_56px_-28px_var(--primary)] motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        onGoal && 'border-price-down/40',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ProductImage category={item.category} className="size-8 rounded-full" />
          <span className="truncate text-xs text-muted-foreground">{item.store}</span>
        </div>
        <div className="relative z-10 -mr-1">
          <ItemActionsMenu item={item} />
        </div>
      </div>
      <Link
        to="/item/$id"
        params={{ id: item.id }}
        className="line-clamp-2 min-h-10 leading-5 font-medium text-balance outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
      >
        {item.name}
      </Link>
      <div className="min-h-5">
        <GoalBadge item={item} />
      </div>
      <Sparkline points={item.sparkline} trend={fresh ? trendOf(item) : 'flat'} fluid />
      <div className="mt-auto flex items-end justify-between gap-2">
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
        <ArrowCircle />
      </div>
    </article>
  );
}
