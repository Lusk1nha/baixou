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

const linkClass =
  'block truncate text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50';

function AlertRow({ alert }: { alert: Alert }) {
  const view = kindView[alert.kind];
  return (
    <li className="relative flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50">
      <div
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          view.className,
        )}
      >
        <view.icon className="size-4" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        {alert.subject === 'flight' ? (
          <Link to="/flights" className={linkClass}>
            {alert.itemName}
          </Link>
        ) : (
          <Link to="/item/$id" params={{ id: alert.itemId }} className={linkClass}>
            {alert.itemName}
          </Link>
        )}
        <p className="mt-0.5 text-sm text-muted-foreground">{message(alert)}</p>
        {alert.previousPrice !== null && alert.kind !== 'item_broken' ? (
          <p className="mt-0.5 text-xs text-muted-foreground/80 tabular-nums">
            {s.fromPrice(formatMoney(alert.previousPrice))}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-xs text-muted-foreground">{formatRelative(alert.createdAt)}</span>
        {!alert.seen ? (
          <span className="size-2 rounded-full bg-primary">
            <span className="sr-only">{s.unseen}</span>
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
        <div className="tile">
          <ErrorState onRetry={() => void alerts.refetch()} />
        </div>
      ) : alerts.data.length === 0 ? (
        <div className="tile">
          <EmptyState icon={BellRing} title={s.emptyTitle} description={s.emptyBody} />
        </div>
      ) : (
        <div className="space-y-6">
          {groupByDay(alerts.data).map((group) => (
            <section key={group.key}>
              <h2 className="mb-2 px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {s[group.key]}
              </h2>
              <ul className="divide-y overflow-hidden tile">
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
