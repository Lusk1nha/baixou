import { useNavigate } from '@tanstack/react-router';
import { AlertCircle, Check, ClipboardPaste, ExternalLink, Link2, Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { ProductImage } from '@/shared/ui/ProductImage';
import { formatMoney } from '@/shared/format/format';
import { type LinkPreview, type Money, parseMoney } from '@/domain';
import { strings } from '@/shared/i18n/strings';
import { useOpenPage } from '@/shared/application/use-open-page';
import { useUiStore } from '@/shared/state/ui';

import { goalOptions } from '../../domain/watchlist';
import { useCopiedLink } from '../../application/use-copied-link';
import { useAddItem, usePreviewLink } from '../../application/watchlist-queries';
import { watchlistStrings as s } from '../../strings';

type GoalChoice = (typeof goalOptions)[number] | 'custom' | 'none';

const below = (price: Money, percent: number): Money =>
  Math.floor((price * (100 - percent)) / 100 / 1000) * 1000 - 10;

function PreviewSkeleton() {
  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <Skeleton className="size-14 rounded-2xl" />
        <div className="flex-1 space-y-2.5">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
      <div className="space-y-2">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {s.preview.reading}
        </p>
        <div className="relative h-1.5 overflow-hidden rounded-full bg-muted">
          <motion.span
            className="absolute inset-y-0 w-1/3 rounded-full bg-primary"
            animate={{ x: ['-100%', '300%'] }}
            transition={{ repeat: Infinity, duration: 1.3, ease: 'easeInOut' }}
          />
        </div>
      </div>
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
    <div className="p-4 sm:p-5">
      <Alert className="bg-status-bad-bg/40 p-4">
        <AlertCircle className="text-status-bad" aria-hidden />
        <AlertTitle className="font-medium">
          {preview.reason === 'unsupported' ? s.preview.unsupportedTitle : s.preview.failTitle}
        </AlertTitle>
        <AlertDescription>{s.preview.reasons[preview.reason]}</AlertDescription>
        <div className="col-start-2 mt-3 flex flex-wrap gap-2">
          <Button variant="outline" onClick={onReset}>
            {s.preview.tryAnother}
          </Button>
          {preview.reason !== 'invalid_link' ? (
            <Button variant="ghost" onClick={() => openPage(preview.url)}>
              <ExternalLink />
              {strings.common.openPage}
            </Button>
          ) : null}
        </div>
      </Alert>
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

  const percent =
    target !== null && !customInvalid ? Math.round((1 - target / preview.price) * 100) : null;

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex items-start gap-4">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 400, damping: 22 }}
        >
          <ProductImage category={preview.category} className="size-14 rounded-2xl" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor="preview-name">
            {s.preview.nameLabel}
          </label>
          <Input
            id="preview-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-9 border-transparent bg-transparent px-1.5 text-base font-semibold shadow-none hover:border-input focus-visible:border-ring"
          />
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-1.5 text-sm text-muted-foreground">
            {preview.store}
            <span className="inline-flex items-center gap-1 rounded-full bg-price-down-bg px-2 py-0.5 text-xs font-medium text-price-down">
              <Check className="size-3" aria-hidden />
              {s.preview.readOk(formatMoney(preview.price))}
            </span>
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-muted/60 p-4">
        <p className="text-sm font-medium">{s.preview.goalTitle}</p>
        <ToggleGroup
          aria-label={s.preview.goalTitle}
          className="mt-3 flex-wrap"
          spacing={2}
          value={[String(choice)]}
          onValueChange={(next) => {
            const picked = next[0];
            if (!picked) return;
            setChoice(
              picked === 'custom' || picked === 'none' ? picked : (Number(picked) as GoalChoice),
            );
          }}
        >
          {chips.map((chip) => (
            <ToggleGroupItem
              key={chip.value}
              value={String(chip.value)}
              className="h-9 rounded-full border bg-card px-3.5 text-sm aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {chip.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {choice === 'custom' ? (
          <div className="mt-3">
            <Input
              autoFocus
              inputMode="decimal"
              aria-label={s.preview.goalCustomLabel}
              aria-invalid={custom !== '' && customInvalid}
              placeholder="R$ 0,00"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              className="h-10 w-44 bg-card"
            />
            {custom !== '' && customInvalid ? (
              <p className="mt-1.5 text-xs text-destructive">{s.preview.goalCustomError}</p>
            ) : null}
          </div>
        ) : null}

        <AnimatePresence mode="wait" initial={false}>
          {percent !== null && target !== null ? (
            <motion.div
              key="goal"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="mt-4"
            >
              <div className="flex items-baseline justify-between gap-3">
                <motion.p
                  key={target}
                  initial={{ opacity: 0.4, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-2xl font-bold tracking-tight text-goal tabular-nums"
                >
                  {formatMoney(target)}
                </motion.p>
                <p className="text-sm text-muted-foreground">
                  {s.preview.savings(formatMoney(preview.price - target), percent)}
                </p>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-card">
                <motion.div
                  className="h-full rounded-full bg-goal"
                  initial={false}
                  animate={{ width: `${Math.round((target / preview.price) * 100)}%` }}
                  transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                />
              </div>
            </motion.div>
          ) : choice === 'none' ? (
            <motion.p
              key="none"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-3 text-sm text-muted-foreground"
            >
              {s.preview.noGoalHint}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" className="h-11 sm:h-9" onClick={onCancel}>
          {s.preview.cancel}
        </Button>
        <Button
          className="h-11 sm:h-9 sm:min-w-32"
          onClick={confirm}
          disabled={add.isPending || customInvalid}
        >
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

  // Reads the clipboard on demand; if the system refuses, the user pastes with the keyboard as before.
  const pasteFromClipboard = () => {
    void navigator.clipboard
      .readText()
      .then((text) => {
        const link = text.trim();
        if (!link) return;
        setUrl(link);
        preview.mutate(link);
      })
      .catch(() => inputRef.current?.focus());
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
  const copied = useCopiedLink(url.trim() === '' && !open);

  return (
    <div className={cn(!bare && 'tile transition-colors focus-within:border-ring')}>
      <form onSubmit={onSubmit} className="flex gap-2 p-2">
        <div className="relative flex-1">
          <Link2
            className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground"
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
            className="h-11 border-transparent bg-transparent pl-10 text-base shadow-none focus-visible:border-transparent focus-visible:ring-0 sm:text-sm dark:bg-transparent"
          />
        </div>
        {preview.data?.ok ? null : url.trim() === '' && !preview.isPending ? (
          <Button
            type="button"
            variant="secondary"
            className="h-11 px-4"
            onClick={pasteFromClipboard}
          >
            <ClipboardPaste />
            {s.pasteButton}
          </Button>
        ) : (
          <Button type="submit" className="h-11 px-4" disabled={preview.isPending}>
            {s.addButton}
          </Button>
        )}
      </form>
      {error ? <p className="px-4 pb-3 text-xs text-destructive">{s.pasteEmpty}</p> : null}
      {copied.link && url.trim() === '' && !open ? (
        <div
          role="status"
          className="mx-2 mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground"
        >
          <ClipboardPaste className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{s.copied.label(copied.link.host)}</span>
          <Button
            size="sm"
            onClick={() => {
              const link = copied.link;
              if (!link) return;
              setUrl(link.url);
              preview.mutate(link.url);
            }}
          >
            {s.copied.add}
          </Button>
          <Button size="sm" variant="ghost" onClick={copied.dismiss}>
            {s.copied.dismiss}
          </Button>
        </div>
      ) : null}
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
