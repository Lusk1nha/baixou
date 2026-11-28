import { motion } from 'motion/react';

import { cn } from '@/lib/utils';
import { ease } from '@/shared/ui/ease';

/** How close today's price is to the goal. Hatched once the goal is reached. */
export function GoalProgress({ target, price }: { target: number; price: number }) {
  const reached = price <= target;
  const ratio = reached ? 1 : Math.max(0.04, target / price);
  return (
    <div className="mt-3 mb-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
      <motion.div
        className={cn(
          'h-full rounded-full',
          reached ? 'bg-price-down/25 hatch text-price-down' : 'bg-goal',
        )}
        initial={{ width: 0 }}
        animate={{ width: `${ratio * 100}%` }}
        transition={{ duration: 1, delay: 0.4, ease: ease }}
      />
    </div>
  );
}
