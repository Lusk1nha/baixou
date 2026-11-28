import { cn } from '@/lib/utils';
import type { PricePoint } from '@/domain';

import { priceVerdict } from '../../domain/item';
import { itemStrings as s } from '../../strings';

const tone = {
  lowest: 'text-price-down',
  good: 'text-price-down',
  inflated: 'text-status-warn',
  high: 'text-muted-foreground',
} as const;

/** One line on what the price means against its own history; nothing when there is not enough history. */
export function VerdictBadge({
  history,
  className,
}: {
  history: PricePoint[];
  className?: string;
}) {
  const verdict = priceVerdict(history);
  if (!verdict) return null;
  const text = verdict.kind === 'lowest' ? s.verdict.lowest(verdict.days) : s.verdict[verdict.kind];
  return <p className={cn('text-xs font-medium', tone[verdict.kind], className)}>{text}</p>;
}
