import { useNavigate } from '@tanstack/react-router';
import { AlertCircle, ExternalLink, Link2, Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { ProductImage } from '@/shared/ui/ProductImage';
import { formatMoney } from '@/shared/format/format';
import { type LinkPreview, type Money, parseMoney } from '@/domain';
import { strings } from '@/shared/i18n/strings';
import { useOpenPage } from '@/shared/application/use-open-page';
import { useUiStore } from '@/shared/state/ui';

import { goalOptions } from '../../domain/watchlist';
import { useAddItem, usePreviewLink } from '../../application/watchlist-queries';
import { watchlistStrings as s } from '../../strings';

type GoalChoice = (typeof goalOptions)[number] | 'custom' | 'none';

const below = (price: Money, percent: number): Money =>
  Math.floor((price * (100 - percent)) / 100 / 1000) * 1000 - 10;

function PreviewSkeleton() {
  return (
    <div className="flex items-center gap-4 p-4">
      <Skeleton className="size-12 rounded-xl" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        {s.preview.reading}
      </p>
    </div>
  );
}

function PreviewFailed({
  preview,
  onReset,
}: {
  preview: Extract<LinkPreview, { ok: false }>;
  onReset: () => void;
}) {
  const openPage = useOpenPage();
  return (
    <div className="flex gap-3 p-4" role="alert">
      <AlertCircle className="mt-0.5 size-5 shrink-0 text-status-bad" aria-hidden />
      <div className="flex-1">
        <p className="font-medium">
          {preview.reason === 'unsupported' ? s.preview.unsupportedTitle : s.preview.failTitle}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">{s.preview.reasons[preview.reason]}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onReset}>
            {s.preview.tryAnother}
          </Button>
          {preview.reason !== 'invalid_link' ? (
            <Button variant="ghost" size="sm" onClick={() => openPage(preview.url)}>
              <ExternalLink />
              {strings.common.openPage}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function PreviewReady({
  preview,
  onCancel,
  onAdded,
}: {
  preview: Extract<LinkPreview, { ok: true }>;
  onCancel: () => void;
  onAdded: () => void;
}) {
  const add = useAddItem();
  const navigate = useNavigate();
  const [name, setName] = useState(preview.name);
  const [choice, setChoice] = useState<GoalChoice>(10);
  const [custom, setCustom] = useState('');

  const customValue = parseMoney(custom);
  const customInvalid =
    choice === 'custom' && (customValue === null || customValue >= preview.price);
  const target =
    choice === 'none' ? null : choice === 'custom' ? customValue : below(preview.price, choice);

  const confirm = () => {
    if (customInvalid) return;
    add.mutate(
      { url: preview.url, name: name.trim() || preview.name, target },
      {
        onSuccess: (item) => {
          toast.success(s.preview.added(item.name));
          onAdded();
          // The item page shows the first price and, a few seconds later, what the other stores have.
          void navigate({ to: '/item/$id', params: { id: item.id } });
        },
      },
    );
  };

  const chips: { value: GoalChoice; label: string }[] = [
    ...goalOptions.map((p) => ({ value: p, label: s.preview.goalBelow(p) })),
    { value: 'custom', label: s.preview.goalCustom },
    { value: 'none', label: s.preview.goalNone },
  ];

  return (
    <div className="p-4">
      <div className="flex items-start gap-4">
        <ProductImage category={preview.category} />
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor="preview-name">
            {s.preview.nameLabel}
          </label>
          <Input
            id="preview-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-8 border-transparent bg-transparent px-1.5 font-medium shadow-none hover:border-input focus-visible:border-ring"
          />
          <p className="mt-1 px-1.5 text-sm text-muted-foreground">
            {preview.store} ·{' '}
            <span className="text-price-down">{s.preview.readOk(formatMoney(preview.price))}</span>
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-muted/60 p-3">
        <p className="text-sm font-medium">
          {s.preview.goalTitle}{' '}
          {target !== null && !customInvalid ? (
            <span className="text-goal tabular-nums">{formatMoney(target)}</span>
          ) : null}
        </p>
        <div
          className="mt-2 flex flex-wrap gap-1.5"
          role="radiogroup"
          aria-label={s.preview.goalTitle}
        >
          {chips.map((chip) => (
            <button
              key={chip.value}
              type="button"
              role="radio"
              aria-checked={choice === chip.value}
              onClick={() => setChoice(chip.value)}
              className={cn(
                'h-7 rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                choice === chip.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>
        {choice === 'custom' ? (
          <div className="mt-2">
            <Input
              autoFocus
              inputMode="decimal"
              aria-label={s.preview.goalCustomLabel}
              aria-invalid={custom !== '' && customInvalid}
              placeholder="R$ 0,00"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              className="h-8 w-40 bg-card"
            />
            {custom !== '' && customInvalid ? (
              <p className="mt-1 text-xs text-destructive">{s.preview.goalCustomError}</p>
            ) : null}
          </div>
        ) : null}
        {choice === 'none' ? (
          <p className="mt-2 text-xs text-muted-foreground">{s.preview.noGoalHint}</p>
        ) : null}
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          {s.preview.cancel}
        </Button>
        <Button onClick={confirm} disabled={add.isPending || customInvalid}>
          {add.isPending ? <Loader2 className="animate-spin" /> : null}
          {s.preview.confirm}
        </Button>
      </div>
    </div>
  );
}

/** Paste a link → preview with the price we just read → choose a goal → watch. */
export function AddItemBar({
  autoFocus,
  onDone,
  bare,
}: {
  autoFocus?: boolean;
  onDone?: () => void;
  /** Inside a dialog: no panel of its own. */
  bare?: boolean;
}) {
  const preview = usePreviewLink();
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusRequest = useUiStore((state) => state.focusAddRequest);

  useEffect(() => {
    if (focusRequest) inputRef.current?.focus();
  }, [focusRequest]);

  const reset = () => {
    preview.reset();
    setUrl('');
  };

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!url.trim()) {
      setError(true);
      return;
    }
    preview.mutate(url.trim());
  };

  const open = preview.isPending || preview.data !== undefined;

  return (
    <div className={cn(!bare && 'tile transition-colors focus-within:border-ring')}>
      <form onSubmit={onSubmit} className="flex gap-2 p-2">
        <div className="relative flex-1">
          <Link2
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            ref={inputRef}
            autoFocus={autoFocus}
            aria-label={s.pasteLabel}
            aria-invalid={error}
            placeholder={s.pastePlaceholder}
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError(false);
            }}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text').trim();
              if (!text) return;
              e.preventDefault();
              setUrl(text);
              preview.mutate(text);
            }}
            className="h-10 border-transparent bg-transparent pl-9 shadow-none focus-visible:border-transparent focus-visible:ring-0 dark:bg-transparent"
          />
        </div>
        {preview.data?.ok ? null : (
          <Button type="submit" className="h-10 px-4" disabled={preview.isPending}>
            {s.addButton}
          </Button>
        )}
      </form>
      {error ? <p className="px-4 pb-3 text-xs text-destructive">{s.pasteEmpty}</p> : null}
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="preview"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="overflow-hidden border-t"
          >
            {preview.isPending ? <PreviewSkeleton /> : null}
            {preview.data?.ok === false ? (
              <PreviewFailed preview={preview.data} onReset={reset} />
            ) : null}
            {preview.data?.ok ? (
              <PreviewReady
                key={preview.data.url}
                preview={preview.data}
                onCancel={reset}
                onAdded={() => {
                  reset();
                  onDone?.();
                }}
              />
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
