import { motion } from 'motion/react';

import { cn } from '@/lib/utils';
import { ease } from '@/shared/ui/ease';

/** How close today's price is to the goal; green once it is reached. */
export function GoalProgress({ target, price }: { target: number; price: number }) {
  const reached = price <= target;
  const ratio = reached ? 1 : Math.max(0.04, target / price);
  return (
    <div className="mt-3 h-1 overflow-hidden rounded-full bg-foreground/10" aria-hidden>
      {/* scaleX, not width: a transform runs on the compositor, a width would lay the page out on every frame. */}
      <motion.div
        className={cn('h-full origin-left rounded-full', reached ? 'bg-price-down' : 'bg-primary')}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: ratio }}
        transition={{ duration: 0.45, delay: 0.1, ease }}
      />
    </div>
  );
}
