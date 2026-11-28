import { ArrowUpRight } from 'lucide-react';

import { cn } from '@/lib/utils';

/** Decorative circle arrow: fills with the brand colour and turns when its card is hovered (`group`). */
export function ArrowCircle({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full border text-foreground transition-all duration-300 group-hover:rotate-45 group-hover:border-transparent group-hover:bg-primary group-hover:text-primary-foreground',
        className,
      )}
    >
      <ArrowUpRight className="size-4" />
    </span>
  );
}
