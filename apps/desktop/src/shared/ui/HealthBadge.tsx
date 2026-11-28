import { cn } from '@/lib/utils';
import { healthView, toneDot } from '@/shared/ui/health-view';
import type { ItemHealth } from '@/domain';

/** Status as a dot and a word: colour never carries the meaning alone, and it stays quiet in a dense table. */
export function HealthBadge({ health, className }: { health: ItemHealth; className?: string }) {
  const view = healthView(health);
  return (
    <span
      title={view.hint}
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap text-foreground/80',
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', toneDot[view.tone])} aria-hidden />
      {view.label}
    </span>
  );
}
