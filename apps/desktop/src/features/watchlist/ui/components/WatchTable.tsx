import { ArrowDown, ArrowUp, ChevronsUpDown, TrendingDown, TrendingUp } from 'lucide-react';
import { motion } from 'motion/react';
import type { KeyboardEvent } from 'react';

import { cn } from '@/lib/utils';
import { formatMoney, formatPercent } from '@/shared/format/format';
import { strings } from '@/shared/i18n/strings';
import { ItemActionsMenu } from '@/features/item';
import { ProductImage } from '@/shared/ui/ProductImage';
import { Sparkline } from '@/shared/ui/Sparkline';
import { priceChange, trendOf, isOnGoal, type WatchItemSummary } from '@/domain';

import { watchlistStrings as s } from '../../strings';
import type { Sort, SortKey } from '../../domain/watchlist';
import { Situation } from './Situation';

const grid =
  'grid grid-cols-[minmax(0,1fr)_96px_80px_164px_32px] items-center gap-3 lg:grid-cols-[minmax(0,1fr)_104px_88px_104px_172px_32px] lg:gap-4';

type WatchTableProps = {
  items: WatchItemSummary[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
  sort: Sort;
  onSort: (key: SortKey) => void;
};

/** The list as a dense table: arrows move the selection, Enter or double click opens the item. */
function SortHeader({
  column,
  label,
  sort,
  onSort,
  right,
}: {
  column: SortKey;
  label: string;
  sort: Sort;
  onSort: (key: SortKey) => void;
  right?: boolean;
}) {
  const active = sort?.key === column;
  const Icon = !active ? ChevronsUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  const name = !active
    ? s.sort.by(label)
    : sort.dir === 'asc'
      ? s.sort.asc(label)
      : s.sort.desc(label);
  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      aria-label={name}
      className={cn(
        'group inline-flex items-center gap-1 rounded-md py-0.5 uppercase outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
        right ? 'justify-self-end' : 'justify-self-start',
        active && 'text-foreground',
      )}
    >
      {label}
      <Icon
        className={cn(
          'size-3 transition-opacity',
          active
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60',
        )}
        aria-hidden
      />
    </button>
  );
}

/** The week's move as a pill that reads at a glance: green down (cheaper), red up, the amount under it. */
function WeekChange({ item }: { item: WatchItemSummary }) {
  const change = priceChange(item.price, item.weekAgoPrice);
  if (!change || change.amount === 0) {
    return <span className="text-xs text-muted-foreground">{strings.common.noChange}</span>;
  }
  const down = change.amount < 0;
  const Icon = down ? TrendingDown : TrendingUp;
  return (
    <div
      className={cn('flex flex-col items-end gap-0.5', item.health !== 'healthy' && 'opacity-60')}
    >
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
          down ? 'bg-price-down-bg text-price-down' : 'bg-price-up-bg text-price-up',
        )}
      >
        <Icon className="size-3" aria-hidden />
        <span className="sr-only">{down ? 'caiu' : 'subiu'}</span>
        {formatPercent(change.ratio)}
      </span>
      <span className="text-[11px] text-muted-foreground tabular-nums">
        {formatMoney(Math.abs(change.amount))}
      </span>
    </div>
  );
}

export function WatchTable({ items, selectedId, onSelect, onOpen, sort, onSort }: WatchTableProps) {
  const announce = !sort
    ? s.sort.announce.default
    : sort.dir === 'asc'
      ? s.sort.announce.asc(
          s.columns[sort.key === 'name' ? 'product' : sort.key === 'state' ? 'state' : sort.key],
        )
      : s.sort.announce.desc(
          s.columns[sort.key === 'name' ? 'product' : sort.key === 'state' ? 'state' : sort.key],
        );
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
        role="group"
        aria-label={s.sort.group}
        className={cn(
          grid,
          'border-b px-4 py-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase',
        )}
      >
        <SortHeader column="name" label={s.columns.product} sort={sort} onSort={onSort} />
        <SortHeader column="price" label={s.columns.price} sort={sort} onSort={onSort} right />
        <SortHeader column="week" label={s.columns.week} sort={sort} onSort={onSort} right />
        <span className="hidden lg:block">{s.columns.trend}</span>
        <SortHeader column="state" label={s.columns.state} sort={sort} onSort={onSort} />
        <span />
      </div>
      <p className="sr-only" role="status">
        {announce}
      </p>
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
          const move = fresh ? priceChange(item.price, item.weekAgoPrice) : null;
          const rail =
            move && move.amount !== 0 ? (move.amount < 0 ? 'bg-price-down' : 'bg-price-up') : null;
          return (
            <motion.div
              key={item.id}
              id={`row-${item.id}`}
              role="option"
              aria-selected={selected}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, delay: Math.min(i, 10) * 0.015 }}
              onClick={() => onSelect(item.id)}
              onDoubleClick={() => onOpen(item.id)}
              className={cn(
                grid,
                'relative h-16 cursor-default rounded-xl px-2 transition-colors hover:bg-foreground/[0.04]',
                fresh && isOnGoal(item) && 'bg-price-down-bg/40',
              )}
            >
              {/* The week's direction, in colour, at the row's edge (the selected row has its own bar). */}
              {rail && !selected ? (
                <span
                  className={cn('absolute inset-y-3 left-0 w-[3px] rounded-full opacity-70', rail)}
                  aria-hidden
                />
              ) : null}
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
                <WeekChange item={item} />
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
                <Situation item={item} />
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
