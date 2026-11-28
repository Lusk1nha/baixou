import { motion } from 'motion/react';

import { cn } from '@/lib/utils';
import { ease } from '@/shared/ui/ease';

/** How close today's price is to the goal; green once it is reached. */
export function GoalProgress({ target, price }: { target: number; price: number }) {
  const reached = price <= target;
  const ratio = reached ? 1 : Math.max(0.04, target / price);
  return (
    <div className="mt-3 h-1 overflow-hidden rounded-full bg-foreground/10" aria-hidden>
      <motion.div
        className={cn('h-full rounded-full', reached ? 'bg-price-down' : 'bg-primary')}
        initial={{ width: 0 }}
        animate={{ width: `${ratio * 100}%` }}
        transition={{ duration: 0.9, delay: 0.3, ease }}
      />
    </div>
  );
}
