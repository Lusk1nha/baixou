import { Minus, TrendingDown, TrendingUp } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { Deal, DealLevel } from '@/domain';

import { flightsStrings as s } from '../../strings';

const look: Record<DealLevel, { className: string; icon: typeof Minus }> = {
  deal: { className: 'bg-price-down/12 text-price-down', icon: TrendingDown },
  normal: { className: 'bg-foreground/6 text-muted-foreground', icon: Minus },
  high: { className: 'bg-price-up/12 text-price-up', icon: TrendingUp },
};

export function DealBadge({ deal }: { deal: Deal }) {
  const level = deal.level;
  const Icon = level ? look[level].icon : Minus;
  return (
    <span
      title={s.deal.source}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        level ? look[level].className : 'bg-foreground/6 text-muted-foreground',
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {level ? s.deal.label[level] : s.deal.unknown}
    </span>
  );
}
