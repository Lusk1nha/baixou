import { Check, ShieldAlert, X } from 'lucide-react';
import { AnimatePresence, motion, stagger, type Variants } from 'motion/react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import type { WatchItemSummary } from '@/domain';
import { useStoreAction, useStores } from '@/features/settings';
import { useMediaQuery } from '@/shared/application/use-media-query';

import { watchlistStrings as s } from '../../strings';

/** How long the "done" answer stays before the card leaves by itself. */
const DONE_MS = 2400;

type Done = 'retry' | 'pause';

const content: Variants = {
  hidden: {},
  show: { transition: { delayChildren: stagger(0.07, { startDelay: 0.12 }) } },
};
const rise: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 380, damping: 28 } },
};

/**
 * One floating card per blocked store (not N item errors), in the bottom-left corner (above the bottom bar on a
 * phone). It stays until the store answers again or the person closes it (for this session); taking an action turns
 * the card into its answer for a moment and then it leaves.
 */
export function StoreSnackbars({ items }: { items: WatchItemSummary[] }) {
  const { data: stores } = useStores();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const wide = useMediaQuery('(min-width: 768px)');

  const blocked = (stores ?? []).filter(
    (store) => store.state === 'blocked' && !closed.has(store.host),
  );
  // A phone has room for one card at a time; the others wait behind it ("+N") until it is closed.
  const shown = wide ? blocked : blocked.slice(0, 1);

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+6.25rem)] z-40 flex flex-col items-start gap-3 md:inset-x-auto md:bottom-5 md:left-5">
      <AnimatePresence initial={false}>
        {shown.map((store) => (
          <StoreSnack
            key={store.host}
            host={store.host}
            name={store.store}
            affected={items.filter((i) => i.host === store.host && i.health === 'blocked').length}
            wide={wide}
            more={wide ? 0 : blocked.length - 1}
            onClose={() => setClosed((now) => new Set(now).add(store.host))}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

function StoreSnack({
  host,
  name,
  affected,
  wide,
  more,
  onClose,
}: {
  host: string;
  name: string;
  affected: number;
  wide: boolean;
  /** Other blocked stores waiting behind this card (phone only). */
  more: number;
  onClose: () => void;
}) {
  const action = useStoreAction();
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(onClose, DONE_MS);
    return () => clearTimeout(timer);
  }, [done, onClose]);

  const run = (kind: Done) =>
    action.mutate({ host, action: kind }, { onSuccess: () => setDone(kind) });

  return (
    <motion.div
      layout
      role="status"
      // On a phone the card can be flicked away sideways.
      drag={wide || done ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.6}
      onDragEnd={(_, info) => {
        if (Math.abs(info.offset.x) > 90 || Math.abs(info.velocity.x) > 500) onClose();
      }}
      // From the left edge on a wide screen, up from below on a phone; it lands with a small overshoot.
      initial={{
        opacity: 0,
        x: wide ? -64 : 0,
        y: wide ? 0 : 48,
        scale: 0.9,
        rotate: wide ? -2 : 0,
      }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }}
      exit={{
        opacity: 0,
        x: wide ? -56 : 0,
        y: wide ? 0 : 24,
        scale: 0.94,
        transition: { duration: 0.22 },
      }}
      transition={{ type: 'spring', stiffness: 360, damping: 24, mass: 0.9 }}
      className="pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-2xl border bg-card/95 text-card-foreground shadow-2xl shadow-status-warn/20 backdrop-blur-xl"
    >
      {/* A light that sweeps the top edge a few times: this card is asking for attention (not forever: an endless
          animation keeps the compositor busy while the card stays open). */}
      {done ? null : (
        <span className="absolute inset-x-0 top-0 h-0.5 overflow-hidden" aria-hidden>
          <motion.span
            className="block h-full w-1/2 bg-gradient-to-r from-transparent via-status-warn to-transparent"
            animate={{ x: ['-100%', '200%'] }}
            transition={{ duration: 2.2, ease: 'linear', repeat: 2 }}
          />
        </span>
      )}
      {wide || done ? null : (
        <span className="mx-auto mt-1.5 block h-1 w-9 rounded-full bg-foreground/15" aria-hidden />
      )}
      <div className="flex gap-3 p-3 md:p-4">
        <span className="relative grid size-9 shrink-0 place-items-center md:size-10">
          {done ? null : (
            <motion.span
              className="absolute inset-0 rounded-xl border-2 border-status-warn"
              animate={{ scale: [1, 1.6], opacity: [0.55, 0] }}
              transition={{ duration: 1.8, ease: 'easeOut', repeat: 2 }}
              aria-hidden
            />
          )}
          <span className="relative grid size-9 place-items-center rounded-xl bg-status-warn-bg text-status-warn md:size-10">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={done ? 'done' : 'blocked'}
                initial={{ scale: 0, rotate: -90 }}
                animate={{ scale: 1, rotate: 0 }}
                exit={{ scale: 0, rotate: 90 }}
                transition={{ type: 'spring', stiffness: 520, damping: 22 }}
              >
                {done ? (
                  <Check className="size-5" aria-hidden />
                ) : (
                  <ShieldAlert className="size-5" aria-hidden />
                )}
              </motion.span>
            </AnimatePresence>
          </span>
        </span>

        <motion.div
          className="min-w-0 flex-1"
          variants={content}
          initial="hidden"
          animate="show"
          key={done ?? 'blocked'}
        >
          {done ? (
            <motion.p variants={rise} className="pt-2 text-sm font-medium">
              {done === 'retry' ? s.banners.retrying : s.banners.storePaused(name)}
            </motion.p>
          ) : (
            <>
              <motion.p variants={rise} className="flex items-center gap-2 text-sm font-medium">
                <span className="min-w-0">{s.banners.storeTitle(name)}</span>
                {more > 0 ? (
                  <span className="shrink-0 rounded-full bg-status-warn-bg px-1.5 py-0.5 text-[11px] leading-none font-semibold text-status-warn tabular-nums">
                    {s.banners.moreStores(more)}
                  </span>
                ) : null}
              </motion.p>
              <motion.p variants={rise} className="mt-0.5 text-sm text-muted-foreground">
                {wide
                  ? s.banners.storeBody(Math.max(affected, 1))
                  : s.banners.storeBodyShort(Math.max(affected, 1))}
              </motion.p>
              <motion.div
                variants={rise}
                className={wide ? 'mt-3 flex flex-wrap gap-2' : 'mt-3 grid grid-cols-2 gap-2'}
              >
                <Button
                  size="sm"
                  className="transition-transform hover:-translate-y-px active:scale-95 max-md:h-11 max-md:px-4"
                  disabled={action.isPending}
                  onClick={() => run('retry')}
                >
                  {wide ? s.banners.tryBrowser : s.banners.tryShort}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="transition-transform hover:-translate-y-px active:scale-95 max-md:h-11 max-md:px-4"
                  disabled={action.isPending}
                  onClick={() => run('pause')}
                >
                  {wide ? s.banners.pauseStore : s.banners.pauseShort}
                </Button>
              </motion.div>
            </>
          )}
        </motion.div>

        {done ? null : (
          <Button
            variant="ghost"
            size="icon-sm"
            className="group -mt-1 -mr-1 shrink-0 max-md:size-11"
            aria-label={s.banners.close}
            onClick={onClose}
          >
            <X className="transition-transform duration-200 group-hover:rotate-90" aria-hidden />
          </Button>
        )}
      </div>
    </motion.div>
  );
}
