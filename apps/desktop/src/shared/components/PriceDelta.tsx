import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

import { cn } from '@/lib/utils';
import { formatMoney, formatPercent, priceChange } from '@/shared/format/format';
import type { Money } from '@/shared/gateway/types';

type PriceDeltaProps = {
  current: Money | null;
  before: Money | null;
  /** Shown when there is no change to report. */
  flatLabel?: string;
  showPercent?: boolean;
  className?: string;
};

export function PriceDelta({
  current,
  before,
  flatLabel,
  showPercent,
  className,
}: PriceDeltaProps) {
  const change = priceChange(current, before);
  if (!change || change.amount === 0) {
    return flatLabel ? (
      <span className={cn('text-xs text-muted-foreground', className)}>{flatLabel}</span>
    ) : null;
  }
  const down = change.amount < 0;
  const Icon = down ? ArrowDownRight : ArrowUpRight;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-xs font-medium tabular-nums',
        down ? 'text-price-down' : 'text-price-up',
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{down ? 'caiu' : 'subiu'}</span>
      {formatMoney(Math.abs(change.amount))}
      {showPercent ? <span className="opacity-80">({formatPercent(change.ratio)})</span> : null}
    </span>
  );
}
