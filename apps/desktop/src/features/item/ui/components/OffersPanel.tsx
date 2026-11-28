import { ExternalLink, Loader2, Plus, Search, X } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { Offer, WatchItemDetail } from '@/domain';
import { useOpenPage } from '@/shared/application/use-open-page';
import { formatMoney, formatRelative } from '@/shared/format/format';
import { errorText } from '@/shared/i18n/strings';
import { HealthBadge } from '@/shared/ui/HealthBadge';

import { useAddOffer, useDropOffer, useFindOffers } from '../../application/item-queries';
import { itemStrings as s } from '../../strings';
import { FoundOffers } from './FoundOffers';

const t = s.offers;

/** The item's stores (D15): each one's price and health, the best one marked, and "add another store". */
export function OffersPanel({ item }: { item: WatchItemDetail }) {
  const only = item.offers.length === 1;
  // Here, not in the row: the row unmounts when its store leaves, and its callbacks would not run.
  const drop = useDropOffer();
  const onDrop = (offer: Offer) => {
    if (only || drop.isPending) return;
    drop.mutate(
      { id: item.id, offerId: offer.id },
      { onSuccess: () => toast(t.dropped(offer.store)) },
    );
  };

  return (
    <section className="tile p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-medium">{t.title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{t.description}</p>
        </div>
        <SearchButton item={item} />
      </div>
      <ul className="mt-3 divide-y">
        {item.offers.map((offer) => (
          <OfferRow
            key={offer.id}
            offer={offer}
            only={only}
            busy={drop.isPending}
            onDrop={() => onDrop(offer)}
          />
        ))}
      </ul>
      <FoundOffers itemId={item.id} candidates={item.candidates} />
      <AddOffer itemId={item.id} />
    </section>
  );
}

type OfferRowProps = { offer: Offer; only: boolean; busy: boolean; onDrop: () => void };

function SearchButton({ item }: { item: WatchItemDetail }) {
  const find = useFindOffers();
  const nothing = find.isSuccess && item.candidates.length === 0;
  // Right after adding, the backend searches the other stores in the background: never searched, one read so far.
  const firstSearch = item.searchedAt === null && item.checks.length <= 1;
  if (firstSearch && !find.isPending) {
    return (
      <p
        role="status"
        className="flex max-w-72 items-start gap-2 text-right text-xs text-muted-foreground"
      >
        <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin text-primary" aria-hidden />
        {t.searchingAfterAdd}
      </p>
    );
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="outline"
        size="sm"
        disabled={find.isPending}
        onClick={() => find.mutate({ id: item.id, value: undefined })}
      >
        {find.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Search />}
        {find.isPending ? t.searching : t.search}
      </Button>
      <p className="max-w-64 text-right text-xs text-muted-foreground" aria-live="polite">
        {nothing
          ? t.nothingNew
          : item.searchedAt
            ? t.searchedAgo(formatRelative(item.searchedAt))
            : t.count(item.offers.length)}
      </p>
    </div>
  );
}

function OfferRow({ offer, only, busy, onDrop }: OfferRowProps) {
  const openPage = useOpenPage();
  const fresh = offer.health === 'healthy';

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{offer.store}</span>
          {offer.best ? (
            <span className="inline-flex h-5 items-center rounded-full bg-status-ok-bg px-2 text-[11px] font-medium text-price-down">
              {t.best}
            </span>
          ) : null}
          {fresh ? null : <HealthBadge health={offer.health} />}
        </div>
        {offer.lastSeenAt ? (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t.seenAgo(formatRelative(offer.lastSeenAt))}
          </p>
        ) : null}
      </div>
      <p
        className={cn(
          'text-base font-semibold tabular-nums',
          offer.best && 'text-price-down',
          !fresh && 'text-muted-foreground',
        )}
      >
        {offer.price === null ? t.noPrice : formatMoney(offer.price)}
      </p>
      <div className="flex items-center">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={t.open(offer.store)}
                onClick={() => openPage(offer.url)}
              />
            }
          >
            <ExternalLink />
          </TooltipTrigger>
          <TooltipContent>{t.open(offer.store)}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={only ? t.dropLast : t.drop(offer.store)}
                aria-disabled={only || busy}
                className={cn(only && 'opacity-40')}
                onClick={onDrop}
              />
            }
          >
            <X />
          </TooltipTrigger>
          <TooltipContent>{only ? t.dropLast : t.drop(offer.store)}</TooltipContent>
        </Tooltip>
      </div>
    </li>
  );
}

function AddOffer({ itemId }: { itemId: string }) {
  const add = useAddOffer();
  const [url, setUrl] = useState('');
  const [missing, setMissing] = useState(false);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!url.trim()) {
      setMissing(true);
      return;
    }
    add.mutate(
      { id: itemId, url: url.trim() },
      {
        onSuccess: (item) => {
          setUrl('');
          const added = item.offers.at(-1);
          if (added?.price != null) toast.success(t.added(added.store, formatMoney(added.price)));
        },
      },
    );
  };

  const error = missing ? t.missing : add.error ? errorText(add.error) : null;

  return (
    <form onSubmit={onSubmit} className="mt-2 rounded-xl bg-muted/60 p-3">
      <label htmlFor="offer-url" className="text-sm font-medium">
        {t.addLabel}
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <Input
          id="offer-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={t.addPlaceholder}
          value={url}
          aria-invalid={error ? true : undefined}
          aria-describedby="offer-hint"
          onChange={(e) => {
            setUrl(e.target.value);
            setMissing(false);
            add.reset();
          }}
          className="min-w-0 flex-1 basis-64 bg-card"
        />
        <Button type="submit" disabled={add.isPending}>
          {add.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus />}
          {add.isPending ? t.adding : t.add}
        </Button>
      </div>
      <p
        id="offer-hint"
        role={error ? 'alert' : undefined}
        className={cn('mt-2 text-xs', error ? 'text-destructive' : 'text-muted-foreground')}
      >
        {error ?? t.addHint}
      </p>
    </form>
  );
}
