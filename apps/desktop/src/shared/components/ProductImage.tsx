import {
  BookOpen,
  Gamepad2,
  Headphones,
  Laptop,
  Package,
  Smartphone,
  Tv,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import type { Category } from '@/shared/gateway/types';

const icons: Record<Category, LucideIcon> = {
  console: Gamepad2,
  phone: Smartphone,
  headphones: Headphones,
  laptop: Laptop,
  tv: Tv,
  reader: BookOpen,
  other: Package,
};

/** Product picture; until the backend caches real images, a category icon on a soft tile. */
export function ProductImage({ category, className }: { category: Category; className?: string }) {
  const Icon = icons[category];
  return (
    <div
      className={cn(
        'flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground',
        className,
      )}
    >
      <Icon className="size-[45%]" strokeWidth={1.75} aria-hidden />
    </div>
  );
}
