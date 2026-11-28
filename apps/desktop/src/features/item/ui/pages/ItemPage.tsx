import { Link } from '@tanstack/react-router';
import { ArrowLeft, ExternalLink, PackageSearch, RefreshCw, Store } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { CountUp } from '@/shared/ui/CountUp';
import { Rise, Stagger } from '@/shared/ui/motion';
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
import { GoalProgress } from '../components/GoalProgress';
import { OffersPanel } from '../components/OffersPanel';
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
    <div className={cn('min-w-0 tile px-5 py-4', className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{children}</div>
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
        <div className="tile">
          {notFound ? (
            <EmptyState icon={PackageSearch} title={s.notFoundTitle} description={s.notFoundBody}>
              <Button nativeButton={false} render={<Link to="/" />}>
                {s.backToList}
              </Button>
            </EmptyState>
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
  const toReview = item.candidates.filter((c) => c.match !== 'different').length;

  return (
    <>
      <BackLink />
      <Stagger className="space-y-4 sm:space-y-6">
        <Rise>
          <header className="tile p-5 sm:p-6">
            <div className="grid gap-5 md:grid-cols-[1fr_auto] md:items-stretch">
              <div className="flex min-w-0 flex-col justify-between gap-5">
                <div className="flex min-w-0 items-start gap-4">
                  <ProductImage
                    category={item.category}
                    imageId={item.hasImage ? item.id : null}
                    className="size-14 rounded-full sm:size-16"
                  />
                  <div className="min-w-0">
                    <h1 className="text-2xl font-semibold tracking-tight text-balance wrap-anywhere sm:text-3xl">
                      {item.name}
                    </h1>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <span>
                        {item.store}
                        {item.offerCount > 1 ? ` · ${s.inStores(item.offerCount)}` : null}
                      </span>
                      <HealthBadge health={item.health} />
                    </div>
                  </div>
                </div>
              </div>
              <div className="tile-ink flex min-w-64 flex-col justify-between gap-6 p-5 sm:p-6">
                <p className="text-sm text-white/70">{s.priceNow}</p>
                <div>
                  <p
                    className={cn(
                      'text-5xl leading-none font-semibold tracking-tight tabular-nums sm:text-6xl',
                      !fresh && 'text-white/60',
                    )}
                  >
                    {item.price === null ? (
                      '—'
                    ) : (
                      <CountUp value={item.price} format={(n) => formatMoney(Math.round(n))} />
                    )}
                  </p>
                  <div className="mt-2 [&_span]:text-white/80">
                    {fresh ? (
                      <PriceDelta
                        current={item.price}
                        before={item.previousPrice}
                        flatLabel={`${strings.common.noChange} ${s.sinceLastCheck}`}
                        showPercent
                        className="text-sm !text-white"
                      />
                    ) : item.lastSeenAt ? (
                      <span className="text-xs">
                        {strings.common.lastSeenAgo(formatRelative(item.lastSeenAt))}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-5 border-t pt-5">
              <div className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:flex sm:flex-wrap sm:items-center">
                <Button
                  className="col-span-3 h-11 sm:h-10 sm:px-5"
                  onClick={() => actions.checkNow(item)}
                  disabled={checking}
                >
                  <RefreshCw className={cn(checking && 'animate-spin')} />
                  {checking ? strings.common.checking : strings.common.checkNow}
                </Button>
                <Button
                  variant="outline"
                  className="h-11 sm:h-10"
                  onClick={() => openPage(item.url)}
                >
                  <ExternalLink />
                  {strings.common.openPage}
                </Button>
                <MarkBoughtDialog
                  itemId={item.id}
                  price={item.price}
                  triggerClassName="h-11 sm:h-10"
                />
                <ItemActionsMenu
                  item={item}
                  scope="manage"
                  outlined
                  className="size-11 sm:size-10"
                />
              </div>
            </div>
          </header>
        </Rise>
        {toReview > 0 ? (
          <Rise>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-accent/40 px-5 py-3">
              <p className="flex items-center gap-2 text-sm font-medium">
                <Store className="size-4 text-primary" aria-hidden />
                {s.found.banner(toReview)}
              </p>
              <Button
                size="sm"
                onClick={() =>
                  document
                    .getElementById('found-offers')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              >
                {s.found.review}
              </Button>
            </div>
          </Rise>
        ) : null}

        {!fresh ? (
          <Rise>
            <div
              className={cn(
                'flex items-start gap-3 rounded-3xl px-4 py-3 text-sm',
                toneClasses[view.tone],
              )}
            >
              <view.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div>
                <p className="font-medium">{view.label}</p>
                <p>{view.hint}</p>
              </div>
            </div>
          </Rise>
        ) : null}

        <Rise className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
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
              showPercent
              className="flex-wrap text-base font-semibold sm:text-lg [&_svg]:size-4.5"
            />
          </Fact>
        </Rise>

        <Rise>
          <PriceChart history={item.history} target={item.target} offers={item.offers} />
        </Rise>

        <Rise>
          <OffersPanel item={item} />
        </Rise>

        <Rise className="grid gap-4 sm:gap-6 lg:grid-cols-2">
          <GoalsPanel
            key={JSON.stringify(item.rules)}
            itemId={item.id}
            rules={item.rules}
            price={item.price}
          />
          <HealthPanel item={item} onCheckNow={() => actions.checkNow(item)} />
        </Rise>
      </Stagger>
    </>
  );
}
