import { cn } from '@/lib/utils';
import { healthView, toneClasses } from '@/shared/domain/item-health-view';
import type { ItemHealth } from '@/shared/gateway/types';

export function HealthBadge({ health, className }: { health: ItemHealth; className?: string }) {
  const view = healthView(health);
  const Icon = view.icon;
  return (
    <span
      title={view.hint}
      className={cn(
        'inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-medium whitespace-nowrap',
        toneClasses[view.tone],
        className,
      )}
    >
      <Icon className="size-3" aria-hidden />
      {view.label}
    </span>
  );
}
