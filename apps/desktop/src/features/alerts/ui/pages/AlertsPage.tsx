import { Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  BellRing,
  CheckCheck,
  PackageCheck,
  Sparkles,
  Target,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/shared/ui/PageHeader';
import { formatMoney, formatRelative } from '@/shared/format/format';
import type { Alert, AlertKind } from '@/domain';
import { EmptyState } from '@/shared/ui/states/EmptyState';
import { ErrorState } from '@/shared/ui/states/ErrorState';

import { groupByDay } from '../../domain/alerts';
import { useAlerts, useMarkAlertsSeen } from '../../application/alerts-queries';
import { alertsStrings as s } from '../../strings';

const kindView: Record<AlertKind, { icon: LucideIcon; className: string }> = {
  below_target: { icon: Target, className: 'bg-price-down-bg text-price-down' },
  new_low: { icon: Sparkles, className: 'bg-accent text-accent-foreground' },
  drop_percent: { icon: TrendingDown, className: 'bg-price-down-bg text-price-down' },
  back_in_stock: { icon: PackageCheck, className: 'bg-accent text-accent-foreground' },
  item_broken: { icon: AlertTriangle, className: 'bg-status-bad-bg text-status-bad' },
};

function message(alert: Alert): string {
  if (alert.kind === 'item_broken') return s.kinds.item_broken;
  return s.kinds[alert.kind](alert.price === null ? '—' : formatMoney(alert.price));
}

function AlertRow({ alert }: { alert: Alert }) {
  const view = kindView[alert.kind];
  return (
    <li className="relative flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50">
      <div
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-xl',
          view.className,
        )}
      >
        <view.icon className="size-4" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <Link
          to="/item/$id"
          params={{ id: alert.itemId }}
          className="block truncate text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {alert.itemName}
        </Link>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {message(alert)}
          {alert.previousPrice !== null && alert.kind !== 'item_broken' ? (
            <span className="text-muted-foreground/70">
              {' '}
              · {s.fromPrice(formatMoney(alert.previousPrice))}
            </span>
          ) : null}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-xs text-muted-foreground">{formatRelative(alert.createdAt)}</span>
        {!alert.seen ? (
          <span className="rounded-full bg-primary px-1.5 text-[10px] leading-4 font-medium text-primary-foreground">
            {s.unseen}
          </span>
        ) : null}
      </div>
    </li>
  );
}

export function AlertsPage() {
  const alerts = useAlerts();
  const markSeen = useMarkAlertsSeen();
  const unseen = alerts.data?.some((a) => !a.seen) ?? false;

  return (
    <>
      <PageHeader
        title={s.title}
        description={s.description}
        actions={
          unseen ? (
            <Button
              variant="outline"
              onClick={() => markSeen.mutate()}
              disabled={markSeen.isPending}
            >
              <CheckCheck />
              {s.markAllSeen}
            </Button>
          ) : null
        }
      />
      {alerts.isPending ? (
        <div className="space-y-2" aria-busy>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 rounded-2xl" />
          ))}
        </div>
      ) : alerts.isError ? (
        <div className="rounded-3xl border bg-card">
          <ErrorState onRetry={() => void alerts.refetch()} />
        </div>
      ) : alerts.data.length === 0 ? (
        <div className="rounded-3xl border bg-card shadow-card">
          <EmptyState icon={BellRing} title={s.emptyTitle} description={s.emptyBody} />
        </div>
      ) : (
        <div className="space-y-6">
          {groupByDay(alerts.data).map((group) => (
            <section key={group.key}>
              <h2 className="mb-2 px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {s[group.key]}
              </h2>
              <ul className="divide-y overflow-hidden rounded-3xl border bg-card shadow-card">
                {group.alerts.map((alert) => (
                  <AlertRow key={alert.id} alert={alert} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
