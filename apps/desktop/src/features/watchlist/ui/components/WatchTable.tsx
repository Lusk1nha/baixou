import { motion } from 'motion/react';
import type { KeyboardEvent } from 'react';

import { cn } from '@/lib/utils';
import { formatMoney } from '@/shared/format/format';
import { strings } from '@/shared/i18n/strings';
import { ItemActionsMenu } from '@/features/item';
import { PriceDelta } from '@/shared/ui/PriceDelta';
import { ProductImage } from '@/shared/ui/ProductImage';
import { Sparkline } from '@/shared/ui/Sparkline';
import { trendOf, type WatchItemSummary } from '@/domain';

import { watchlistStrings as s } from '../../strings';
import { GoalBadge } from './WatchCard';

const grid =
  'grid grid-cols-[minmax(0,1fr)_100px_88px_132px_32px] items-center gap-4 lg:grid-cols-[minmax(0,1fr)_104px_88px_104px_148px_32px]';

type WatchTableProps = {
  items: WatchItemSummary[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
};

/** The list as a dense table: arrows move the selection, Enter or double click opens the item. */
export function WatchTable({ items, selectedId, onSelect, onOpen }: WatchTableProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = items.findIndex((i) => i.id === selectedId);
    const move = (to: number) => {
      const next = items[Math.min(Math.max(to, 0), items.length - 1)];
      if (next) {
        event.preventDefault();
        onSelect(next.id);
        document.getElementById(`row-${next.id}`)?.scrollIntoView({ block: 'nearest' });
      }
    };
    if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === 'Enter' && selectedId) onOpen(selectedId);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={cn(
          grid,
          'border-b px-4 py-2.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase',
        )}
        aria-hidden
      >
        <span>{s.columns.product}</span>
        <span className="text-right">{s.columns.price}</span>
        <span className="text-right">{s.columns.week}</span>
        <span className="hidden lg:block">{s.columns.trend}</span>
        <span>{s.columns.state}</span>
        <span />
      </div>
      <div
        role="listbox"
        aria-label={s.title}
        aria-activedescendant={selectedId ? `row-${selectedId}` : undefined}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset"
      >
        {items.map((item, i) => {
          const selected = item.id === selectedId;
          const fresh = item.health === 'healthy';
          return (
            <motion.div
              key={item.id}
              id={`row-${item.id}`}
              role="option"
              aria-selected={selected}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: Math.min(i, 10) * 0.03 }}
              onClick={() => onSelect(item.id)}
              onDoubleClick={() => onOpen(item.id)}
              className={cn(
                grid,
                'relative h-14 cursor-default rounded-xl px-2 transition-colors hover:bg-foreground/[0.04]',
              )}
            >
              {selected ? (
                <motion.span
                  layoutId="row-selected"
                  className="absolute inset-0 rounded-xl bg-foreground/[0.06] before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-full before:bg-primary"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              ) : null}
              <div className="relative flex min-w-0 items-center gap-3">
                <ProductImage
                  category={item.category}
                  imageId={item.hasImage ? item.id : null}
                  className="size-9 rounded-lg"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.offerCount > 1 ? s.storeIn(item.store, item.offerCount) : item.store}
                  </p>
                </div>
              </div>
              <p
                className={cn(
                  'relative text-right text-sm font-semibold tabular-nums',
                  !fresh && 'text-muted-foreground',
                )}
              >
                {item.price === null ? strings.common.noPrice : formatMoney(item.price)}
              </p>
              <div className="relative flex justify-end">
                <PriceDelta
                  current={item.price}
                  before={item.weekAgoPrice}
                  flatLabel={strings.common.noChange}
                  className="text-xs"
                />
              </div>
              <div className="relative hidden lg:block">
                <Sparkline
                  points={item.sparkline}
                  trend={fresh ? trendOf(item) : 'flat'}
                  width={96}
                  height={28}
                />
              </div>
              <div className="relative min-w-0 overflow-hidden">
                <GoalBadge item={item} />
              </div>
              <div
                className="relative z-10"
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
              >
                <ItemActionsMenu item={item} />
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
