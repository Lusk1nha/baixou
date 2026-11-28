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

import { useState } from 'react';

import { cn } from '@/lib/utils';
import type { Category } from '@/domain';
import { useProductImage } from '@/shared/application/use-product-image';

const icons: Record<Category, LucideIcon> = {
  console: Gamepad2,
  phone: Smartphone,
  headphones: Headphones,
  laptop: Laptop,
  tv: Tv,
  reader: BookOpen,
  other: Package,
};

/** Product picture: the cached photo when the item has one (`imageId` is its id), else a category icon on a soft tile.
 * A photo that fails to load falls back to the icon. Photos load lazily and decode off the main thread: a long list
 * only pays for the rows on screen. */
export function ProductImage({
  category,
  imageId,
  className,
}: {
  category: Category;
  imageId?: string | null;
  className?: string;
}) {
  const src = useProductImage(imageId);
  const [failed, setFailed] = useState(false);
  const Icon = icons[category];
  return (
    <div
      className={cn(
        'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground',
        className,
      )}
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className="size-full bg-white object-contain"
        />
      ) : (
        <Icon className="size-[45%]" strokeWidth={1.75} aria-hidden />
      )}
    </div>
  );
}
