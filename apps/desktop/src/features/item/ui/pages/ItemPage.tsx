import { Link } from '@tanstack/react-router';
import { ArrowLeft, ExternalLink, PackageSearch, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { PriceDelta } from '@/shared/ui/PriceDelta';
import { ProductImage } from '@/shared/ui/ProductImage';
import { healthView, toneClasses } from '@/shared/ui/health-view';
import { distanceToGoal } from '@/domain';
import { formatMoney, formatRelative } from '@/shared/format/format';
import { strings } from '@/shared/i18n/strings';
import { useOpenPage } from '@/shared/application/use-open-page';
import { EmptyState } from '@/shared/ui/states/EmptyState';
import { ErrorState } from '@/shared/ui/states/ErrorState';

import { GoalsPanel } from '../components/GoalsPanel';
import { HealthPanel } from '../components/HealthPanel';
import { ItemActionsMenu } from '../components/ItemActionsMenu';
import { MarkBoughtDialog } from '../components/MarkBoughtDialog';
import { PriceChart } from '../components/PriceChart';
import { useItemActions } from '../../application/useItemActions';
import { useItem } from '../../application/item-queries';
import { itemStrings as s } from '../../strings';

function BackLink() {
  return (
    <Link
      to="/"
      className="mb-5 inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {s.back}
    </Link>
  );
}

function Fact({
  label,
  children,
  hint,
  className,
}: {
  label: string;
  children: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0 rounded-3xl border bg-card px-5 py-4 shadow-card', className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-1 text-lg font-semibold tracking-tight tabular-nums">{children}</div>
      {hint ? <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

function ItemSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 rounded-2xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-4 w-1/4" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}

export function ItemPage({ id }: { id: string }) {
  const openPage = useOpenPage();
  const query = useItem(id);
  const actions = useItemActions();

  if (query.isPending) {
    return (
      <>
        <BackLink />
        <ItemSkeleton />
      </>
    );
  }

  if (query.isError) {
    const notFound = query.error.message === 'item.not_found';
    return (
      <>
        <BackLink />
        <div className="rounded-3xl border bg-card">
          {notFound ? (
            <EmptyState icon={PackageSearch} title={s.notFoundTitle} description={s.notFoundBody} />
          ) : (
            <ErrorState onRetry={() => void query.refetch()} />
          )}
        </div>
      </>
    );
  }

  const item = query.data;
  const view = healthView(item.health);
  const fresh = item.health === 'healthy';
  const toGoal = distanceToGoal(item.price, item.target);
  const checking = actions.checking === item.id;

  return (
    <>
      <BackLink />
      <header className="mb-6 overflow-hidden rounded-3xl border bg-card p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <ProductImage category={item.category} className="size-14 rounded-2xl sm:size-16" />
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
                {item.name}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>{item.store}</span>
                <HealthBadge health={item.health} />
              </div>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-xs text-muted-foreground">{s.priceNow}</p>
            <p
              className={cn(
                'text-4xl font-semibold tracking-tight tabular-nums',
                !fresh && 'text-muted-foreground',
              )}
            >
              {item.price === null ? '—' : formatMoney(item.price)}
            </p>
            <div className="mt-0.5">
              {fresh ? (
                <PriceDelta
                  current={item.price}
                  before={item.previousPrice}
                  flatLabel={`${strings.common.noChange} ${s.sinceLastCheck}`}
                  showPercent
                  className="text-sm"
                />
              ) : item.lastSeenAt ? (
                <span className="text-xs text-muted-foreground">
                  {strings.common.lastSeenAgo(formatRelative(item.lastSeenAt))}
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t pt-4">
          <Button onClick={() => actions.checkNow(item)} disabled={checking}>
            <RefreshCw className={cn(checking && 'animate-spin')} />
            {strings.common.checkNow}
          </Button>
          <Button variant="outline" onClick={() => openPage(item.url)}>
            <ExternalLink />
            {strings.common.openPage}
          </Button>
          <MarkBoughtDialog itemId={item.id} price={item.price} />
          <ItemActionsMenu item={item} />
        </div>
      </header>

      {!fresh ? (
        <div
          className={cn(
            'mb-6 flex items-start gap-3 rounded-3xl px-4 py-3 text-sm',
            toneClasses[view.tone],
          )}
        >
          <view.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">{view.label}</p>
            <p className="opacity-90">{view.hint}</p>
          </div>
        </div>
      ) : null}

      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <Fact
            className="col-span-2 sm:col-span-1"
            label={s.goal}
            hint={
              toGoal === null ? null : toGoal <= 0 ? (
                <span className="font-medium text-price-down">{s.goalReached}</span>
              ) : (
                s.toGoal(formatMoney(toGoal))
              )
            }
          >
            {item.target === null ? (
              <span className="text-muted-foreground">{s.noGoal}</span>
            ) : (
              <span className="text-goal">{formatMoney(item.target)}</span>
            )}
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
              showPercent
              className="flex-wrap text-base font-semibold sm:text-lg [&_svg]:size-4.5"
            />
          </Fact>
        </div>

        <PriceChart history={item.history} target={item.target} />

        <div className="grid gap-6 lg:grid-cols-2">
          <GoalsPanel
            key={JSON.stringify(item.rules)}
            itemId={item.id}
            rules={item.rules}
            price={item.price}
          />
          <HealthPanel item={item} onCheckNow={() => actions.checkNow(item)} />
        </div>
      </div>
    </>
  );
}
