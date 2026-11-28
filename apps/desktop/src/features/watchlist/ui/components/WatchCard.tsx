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
import { isLowestEver, isOnGoal, trendOf, type WatchItemSummary } from '@/domain';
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

  return (
    <article
      className={cn(
        'group relative flex h-full flex-col gap-2.5 tile p-3.5 transition-colors duration-200 hover:border-foreground/25 motion-reduce:transition-none',
        onGoal && 'border-price-down/40',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ProductImage category={item.category} className="size-8 rounded-full" />
          <span className="truncate text-xs text-muted-foreground">
            {item.offerCount > 1 ? s.storeIn(item.store, item.offerCount) : item.store}
          </span>
        </div>
        <div className="relative z-10 -mr-1">
          <ItemActionsMenu item={item} />
        </div>
      </div>
      <Link
        to="/item/$id"
        params={{ id: item.id }}
        className="line-clamp-2 leading-5 font-medium text-balance outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
      >
        {item.name}
      </Link>
      <div className="min-h-5">
        <GoalBadge item={item} />
      </div>
      <Sparkline points={item.sparkline} trend={fresh ? trendOf(item) : 'flat'} fluid height={44} />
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
        <Button
          variant="outline"
          size="icon-lg"
          className="relative z-10 size-11 rounded-full"
          aria-label={strings.common.checkNow}
          disabled={checking}
          onClick={() => actions.checkNow(item)}
        >
          <RefreshCw className={cn('size-4', checking && 'animate-spin')} />
        </Button>
      </div>
    </article>
  );
}
