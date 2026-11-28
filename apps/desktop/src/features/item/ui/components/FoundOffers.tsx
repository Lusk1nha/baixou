import { ExternalLink, Loader2, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { Candidate } from '@/domain';
import { useOpenPage } from '@/shared/application/use-open-page';
import { formatMoney } from '@/shared/format/format';

import { hostTrust, preTicked } from '../../domain/item';
import { useAcceptCandidate, useRejectCandidate } from '../../application/item-queries';
import { itemStrings as s } from '../../strings';

const t = s.found;

/** The review card (D16): proven matches pre-ticked, probable ones unticked with their reason (pre-ticked when the AI
 * judge says it is the same product), discarded ones folded away. Nothing is watched without the user's click. */
export function FoundOffers({ itemId, candidates }: { itemId: string; candidates: Candidate[] }) {
  const accept = useAcceptCandidate();
  const reject = useRejectCandidate();
  // Only what the user changed is kept; a proven match starts ticked, so new results from a later search do too.
  const [ticks, setTicks] = useState<Map<string, boolean>>(() => new Map());
  const ticked = preTicked(candidates);
  const isPicked = (c: Candidate) => ticks.get(c.id) ?? ticked.has(c.id);
  const [showDiscarded, setShowDiscarded] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const shown = candidates.filter((c) => c.match !== 'different');
  const discarded = candidates.filter((c) => c.match === 'different');
  const chosen = candidates.filter(isPicked);

  if (candidates.length === 0) return null;

  const toggle = (c: Candidate) => setTicks((before) => new Map(before).set(c.id, !isPicked(c)));

  const acceptChosen = async () => {
    setAccepting(true);
    let added = 0;
    // One at a time: each page is read before it becomes a store, and stores are visited politely.
    for (const c of chosen) {
      try {
        await accept.mutateAsync({ id: itemId, value: c.id });
        added += 1;
      } catch {
        // the failed one is already explained by the global error toast; the rest still go
      }
    }
    setAccepting(false);
    if (added) toast.success(t.accepted(added));
  };

  const row = (c: Candidate) => (
    <CandidateRow
      key={c.id}
      candidate={c}
      checked={isPicked(c)}
      disabled={accepting}
      onToggle={() => toggle(c)}
      onDiscard={() => reject.mutate({ id: itemId, value: c.id })}
    />
  );

  return (
    <div
      id="found-offers"
      className="mt-3 scroll-mt-6 rounded-xl border border-primary/25 bg-accent/40 p-3"
    >
      <p className="text-sm font-medium">{t.title}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>
      <ul className="mt-2 divide-y divide-border/60">
        {shown.map(row)}
        {showDiscarded ? discarded.map(row) : null}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {discarded.length ? (
          <Button variant="ghost" size="sm" onClick={() => setShowDiscarded(!showDiscarded)}>
            {showDiscarded ? t.hideDiscarded : t.showDiscarded(discarded.length)}
          </Button>
        ) : (
          <span />
        )}
        <Button disabled={chosen.length === 0 || accepting} onClick={() => void acceptChosen()}>
          {accepting ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {accepting ? t.accepting : t.accept(chosen.length)}
        </Button>
      </div>
    </div>
  );
}

type CandidateRowProps = {
  candidate: Candidate;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
  onDiscard: () => void;
};

function CandidateRow({ candidate: c, checked, disabled, onToggle, onDiscard }: CandidateRowProps) {
  const openPage = useOpenPage();
  const reasons = c.reasons.map((r) => t.reasons[r] ?? r);
  if (c.seller) reasons.push(t.soldBy(c.seller));
  const id = `candidate-${c.id}`;
  const trust = c.match === 'probable' ? hostTrust(c.hostRecord) : null;
  const decided = c.hostRecord.accepted + c.hostRecord.rejected;

  return (
    <li className={cn('flex items-center gap-3 py-2.5', c.match === 'different' && 'opacity-75')}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onToggle}
        className="size-4 shrink-0 accent-primary"
      />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{c.store}</span>
          <span
            className={cn(
              'text-xs',
              c.match === 'same' ? 'text-price-down' : 'text-muted-foreground',
            )}
          >
            {reasons.join(' · ')}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground" title={c.title}>
          {c.title}
        </span>
        {trust ? (
          <span className="mt-1 block text-xs text-muted-foreground">
            {trust === 'trusted'
              ? t.trusted(c.hostRecord.accepted, decided)
              : t.distrusted(c.hostRecord.rejected, decided)}
          </span>
        ) : null}
        {c.opinion ? (
          <span
            className={cn(
              'mt-1 flex items-start gap-1 text-xs',
              c.opinion.verdict === 'same' ? 'text-price-down' : 'text-muted-foreground',
            )}
          >
            <Sparkles className="mt-px size-3 shrink-0" aria-hidden />
            {/* A "same" opinion only says the specs match: the label is enough, its reason stays on hover. "Variant" and
                "different" say why the result is left unticked, so their reason shows. */}
            <span title={c.opinion.reason}>
              <span className="font-medium">{t.opinion[c.opinion.verdict]}</span>
              {c.opinion.verdict === 'same' ? null : ` · ${c.opinion.reason}`}
            </span>
          </span>
        ) : null}
      </label>
      <span className="text-sm font-semibold tabular-nums">
        {c.price === null ? t.noPrice : formatMoney(c.price)}
      </span>
      <div className="flex items-center">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t.open(c.store)}
                onClick={() => openPage(c.url)}
              />
            }
          >
            <ExternalLink />
          </TooltipTrigger>
          <TooltipContent>{t.open(c.store)}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t.discard(c.store)}
                disabled={disabled}
                onClick={onDiscard}
              />
            }
          >
            <X />
          </TooltipTrigger>
          <TooltipContent>{t.discard(c.store)}</TooltipContent>
        </Tooltip>
      </div>
    </li>
  );
}
