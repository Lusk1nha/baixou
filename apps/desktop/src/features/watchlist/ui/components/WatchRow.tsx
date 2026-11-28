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
import { watchlistStrings as s } from '../../strings';

function GoalBadge({ item }: { item: WatchItemSummary }) {
  if (item.health !== 'healthy') return <HealthBadge health={item.health} />;
  if (isOnGoal(item)) {
    return (
      <span className="inline-flex h-5 items-center rounded-full bg-price-down-bg px-2 text-[11px] font-medium text-price-down">
        {strings.common.onGoal}
      </span>
    );
  }
  if (isLowestEver(item)) {
    return (
      <span className="inline-flex h-5 items-center rounded-full bg-accent px-2 text-[11px] font-medium text-accent-foreground">
        {strings.common.lowestEver}
      </span>
    );
  }
  if (item.target === null) return null;
  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {strings.common.goal(formatMoney(item.target))}
    </span>
  );
}

export function WatchRow({ item }: { item: WatchItemSummary }) {
  const fresh = item.health === 'healthy';
  const onGoal = isOnGoal(item);

  return (
    <div
      className={cn(
        'group relative grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-4 rounded-2xl border bg-card px-4 py-3.5 shadow-xs transition-[border-color,box-shadow] hover:border-foreground/15 hover:shadow-sm',
        onGoal && 'border-price-down/40 hover:border-price-down/60',
      )}
    >
      <ProductImage category={item.category} />
      <div className="min-w-0">
        <Link
          to="/item/$id"
          params={{ id: item.id }}
          className="block truncate font-medium outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {item.name}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-muted px-2 text-[11px] leading-5 text-muted-foreground">
            {item.offerCount > 1 ? s.storeIn(item.store, item.offerCount) : item.store}
          </span>
          <GoalBadge item={item} />
        </div>
      </div>
      <div className="hidden sm:block">
        <Sparkline points={item.sparkline} trend={fresh ? trendOf(item) : 'flat'} />
      </div>
      <div className="flex items-center gap-1">
        <div className="min-w-28 text-right">
          {item.price === null ? (
            <p className="text-sm text-muted-foreground">{strings.common.noPrice}</p>
          ) : (
            <p
              className={cn(
                'text-[17px] font-semibold tracking-tight tabular-nums',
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
        <div className="relative z-10">
          <ItemActionsMenu item={item} />
        </div>
      </div>
    </div>
  );
}
