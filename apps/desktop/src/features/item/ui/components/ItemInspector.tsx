import { Link } from '@tanstack/react-router';
import { ArrowUpRight, ExternalLink, PackageSearch, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { distanceToGoal } from '@/domain';
import { formatMoney, formatRelative } from '@/shared/format/format';
import { strings } from '@/shared/i18n/strings';
import { useOpenPage } from '@/shared/application/use-open-page';
import { CountUp } from '@/shared/ui/CountUp';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { PriceDelta } from '@/shared/ui/PriceDelta';
import { ProductImage } from '@/shared/ui/ProductImage';
import { EmptyState } from '@/shared/ui/states/EmptyState';

import { useItem } from '../../application/item-queries';
import { useItemActions } from '../../application/useItemActions';
import { itemStrings as s } from '../../strings';
import { GoalProgress } from './GoalProgress';
import { ItemActionsMenu } from './ItemActionsMenu';
import { PriceChart } from './PriceChart';
import { VerdictBadge } from './VerdictBadge';

function Fact({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-xl border px-3 py-2.5', className)}>
      <p className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</p>
      <div className="mt-1 text-[15px] font-semibold tabular-nums">{children}</div>
    </div>
  );
}

/** Right-hand panel of the list: the selected item at a glance, with the chart. The full page is one click away. */
export function ItemInspector({ id }: { id: string }) {
  const query = useItem(id);
  const actions = useItemActions();
  const openPage = useOpenPage();

  if (query.isPending) {
    return (
      <div className="space-y-4 p-5" aria-busy>
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-48 rounded-xl" />
      </div>
    );
  }
  if (query.isError) {
    return <EmptyState icon={PackageSearch} title={s.notFoundTitle} description={s.notFoundBody} />;
  }

  const item = query.data;
  const fresh = item.health === 'healthy';
  const toGoal = distanceToGoal(item.price, item.target);
  const checking = actions.checking === item.id;

  return (
    <div className="space-y-4 p-5">
      <div className="flex items-start gap-3">
        <ProductImage
          category={item.category}
          imageId={item.hasImage ? item.id : null}
          className="size-11 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <h2 className="leading-snug font-semibold text-balance wrap-anywhere">{item.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>{item.store}</span>
            <HealthBadge health={item.health} />
          </div>
        </div>
        <ItemActionsMenu item={item} />
      </div>

      <div className="rounded-xl border p-4">
        <p className="text-xs text-muted-foreground">{s.priceNow}</p>
        <p
          className={cn(
            'mt-1 text-4xl leading-none font-semibold tracking-tight tabular-nums',
            !fresh && 'text-muted-foreground',
          )}
        >
          {item.price === null ? (
            '—'
          ) : (
            <CountUp value={item.price} format={(n) => formatMoney(Math.round(n))} />
          )}
        </p>
        <div className="mt-2">
          {fresh ? (
            <PriceDelta
              current={item.price}
              before={item.previousPrice}
              flatLabel={`${strings.common.noChange} ${s.sinceLastCheck}`}
              showPercent
              className="text-xs"
            />
          ) : item.lastSeenAt ? (
            <span className="text-xs">
              {strings.common.lastSeenAgo(formatRelative(item.lastSeenAt))}
            </span>
          ) : null}
        </div>
        {fresh ? <VerdictBadge history={item.history} className="mt-2" /> : null}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Fact label={s.goal} className="col-span-2">
          <div className="flex items-baseline justify-between gap-2">
            {item.target === null ? (
              <span className="text-muted-foreground">{s.noGoal}</span>
            ) : (
              <span className="text-goal">{formatMoney(item.target)}</span>
            )}
            {toGoal !== null ? (
              <span className="text-xs font-medium text-muted-foreground">
                {toGoal <= 0 ? s.goalReached : s.toGoal(formatMoney(toGoal))}
              </span>
            ) : null}
          </div>
          {item.target !== null && item.price !== null ? (
            <GoalProgress target={item.target} price={item.price} />
          ) : null}
        </Fact>
        <Fact label={s.lowest}>
          <span className="text-price-down">
            {item.lowestPrice === null ? '—' : formatMoney(item.lowestPrice)}
          </span>
        </Fact>
        <Fact label={s.weekLabel}>
          <PriceDelta
            current={item.price}
            before={item.weekAgoPrice}
            flatLabel={strings.common.noChange}
            className="text-[15px] font-semibold"
          />
        </Fact>
      </div>

      <PriceChart
        history={item.history}
        target={item.target}
        offers={item.offers}
        className="rounded-xl p-4 shadow-none"
      />

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => actions.checkNow(item)} disabled={checking}>
          <RefreshCw className={cn(checking && 'animate-spin')} />
          {strings.common.checkNow}
        </Button>
        <Button variant="outline" onClick={() => openPage(item.url)}>
          <ExternalLink />
          {strings.common.openPage}
        </Button>
        <Button
          variant="ghost"
          className="ml-auto"
          nativeButton={false}
          render={<Link to="/item/$id" params={{ id: item.id }} />}
        >
          {s.details}
          <ArrowUpRight />
        </Button>
      </div>
    </div>
  );
}
