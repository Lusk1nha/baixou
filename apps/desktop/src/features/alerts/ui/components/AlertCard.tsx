import { Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowUpRight,
  PackageCheck,
  Plane,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';

import { priceChange, type Alert, type AlertKind } from '@/domain';
import { cn } from '@/lib/utils';
import { formatDateTime, formatMoney, formatPercent, formatRelative } from '@/shared/format/format';
import { ease } from '@/shared/ui/ease';

import { alertsStrings as s } from '../../strings';

/** Colour, icon and tag per kind: the rail, the chip and the tag share one tone. */
const kindView: Record<AlertKind, { icon: LucideIcon; rail: string; chip: string; tag: string }> = {
  below_target: {
    icon: Target,
    rail: 'bg-price-down',
    chip: 'bg-price-down-bg text-price-down',
    tag: 'text-price-down',
  },
  new_low: { icon: Sparkles, rail: 'bg-goal', chip: 'bg-goal/15 text-goal', tag: 'text-goal' },
  verdict_low: {
    icon: TrendingDown,
    rail: 'bg-price-down',
    chip: 'bg-price-down-bg text-price-down',
    tag: 'text-price-down',
  },
  drop_percent: {
    icon: TrendingDown,
    rail: 'bg-price-down',
    chip: 'bg-price-down-bg text-price-down',
    tag: 'text-price-down',
  },
  back_in_stock: {
    icon: PackageCheck,
    rail: 'bg-status-ok',
    chip: 'bg-status-ok-bg text-status-ok',
    tag: 'text-status-ok',
  },
  item_broken: {
    icon: AlertTriangle,
    rail: 'bg-status-bad',
    chip: 'bg-status-bad-bg text-status-bad',
    tag: 'text-status-bad',
  },
};

const linkClass =
  'mt-0.5 block truncate text-[15px] font-semibold outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50';

/** One alert: what happened (tag), to what (name and store), and the price with how far it moved. */
export function AlertCard({ alert, index }: { alert: Alert; index: number }) {
  const view = kindView[alert.kind];
  const Icon = alert.subject === 'flight' ? Plane : view.icon;
  const broken = alert.kind === 'item_broken';
  const verdict = alert.kind === 'verdict_low';
  // For a verdict alert `previousPrice` is how far below normal Google says it is, not an earlier price.
  const change = broken || verdict ? null : priceChange(alert.price, alert.previousPrice);
  const down = change !== null && change.amount < 0;

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
      transition={{ duration: 0.25, ease, delay: Math.min(index, 8) * 0.02 }}
      className={cn(
        'group relative flex items-start gap-4 overflow-hidden rounded-2xl border bg-card py-4 pr-4 pl-5 transition-[border-color,background-color,transform] duration-200 hover:-translate-y-px hover:border-foreground/25 motion-reduce:transition-none',
        !alert.seen && 'border-primary/30 bg-primary/[0.05]',
      )}
    >
      <span className={cn('absolute inset-y-3 left-0 w-1 rounded-r-full', view.rail)} aria-hidden />
      <span className="relative mt-0.5 shrink-0">
        {!alert.seen ? (
          <motion.span
            className={cn('absolute inset-0 rounded-xl', view.chip)}
            animate={{ scale: [1, 1.28], opacity: [0.45, 0] }}
            // A few pulses, then still: an endless one keeps the compositor busy for as long as the page is open.
            transition={{ duration: 1.8, ease: 'easeOut', repeat: 2 }}
            aria-hidden
          />
        ) : null}
        <span className={cn('relative grid size-11 place-items-center rounded-xl', view.chip)}>
          <Icon className="size-5" aria-hidden />
        </span>
      </span>

      <div className="min-w-0 flex-1 pl-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn('text-[11px] font-semibold tracking-wide uppercase', view.tag)}>
            {s.tags[alert.kind]}
          </span>
          {!alert.seen ? (
            <span className="rounded-full bg-primary px-1.5 py-px text-[10px] font-semibold tracking-wide text-primary-foreground uppercase">
              {s.unseen}
            </span>
          ) : null}
        </div>

        {alert.subject === 'flight' ? (
          <Link to="/flights" className={linkClass}>
            {alert.itemName}
          </Link>
        ) : (
          <Link to="/item/$id" params={{ id: alert.itemId }} className={linkClass}>
            {alert.itemName}
          </Link>
        )}

        {broken ? (
          <p className="mt-1 text-sm text-muted-foreground">{s.broken}</p>
        ) : alert.price !== null ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="text-xl leading-none font-bold tracking-tight tabular-nums">
              {formatMoney(alert.price)}
            </span>
            {change && change.amount !== 0 ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
                  down ? 'bg-price-down-bg text-price-down' : 'bg-price-up-bg text-price-up',
                )}
              >
                {down ? (
                  <TrendingDown className="size-3" aria-hidden />
                ) : (
                  <TrendingUp className="size-3" aria-hidden />
                )}
                <span className="sr-only">{down ? s.fell : s.rose}</span>
                {formatPercent(change.ratio)}
              </span>
            ) : null}
            {verdict ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {alert.previousPrice !== null && alert.previousPrice > 0
                  ? s.belowNormal(formatMoney(alert.previousPrice))
                  : s.belowNormalUnknown}
              </span>
            ) : alert.previousPrice !== null ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {s.fromPrice(formatMoney(alert.previousPrice))}
              </span>
            ) : null}
          </div>
        ) : null}

        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          {alert.store ? <span className="truncate">{alert.store}</span> : null}
          {alert.store ? <span aria-hidden>·</span> : null}
          <time dateTime={alert.createdAt} title={formatDateTime(alert.createdAt)}>
            {formatRelative(alert.createdAt)}
          </time>
        </p>
      </div>

      <ArrowUpRight
        className="mt-1 size-4 shrink-0 text-muted-foreground opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 max-md:hidden"
        aria-hidden
      />
    </motion.li>
  );
}
