import { ExternalLink, Loader2, Pencil, Plus, Search, Trophy, X } from 'lucide-react';
import { useRef, useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { type Money, type Offer, type WatchItemDetail, parseMoney } from '@/domain';
import { useOpenPage } from '@/shared/application/use-open-page';
import { formatMoney, formatRelative } from '@/shared/format/format';
import { errorCode, errorText } from '@/shared/i18n/strings';
import { HealthBadge } from '@/shared/ui/HealthBadge';

import {
  useAddOffer,
  useDropOffer,
  useFindOffers,
  useManualSearches,
  useOpenManualSearch,
  useSetOfferPrice,
} from '../../application/item-queries';
import { itemStrings as s } from '../../strings';
import { FoundOffers } from './FoundOffers';
import { storeColors } from './store-colors';

const t = s.offers;

/** The item's stores (D15): each one's price and health, the best one marked, and "add another store". */
export function OffersPanel({ item }: { item: WatchItemDetail }) {
  const only = item.offers.length === 1;
  // The best fresh price: what every other store is compared with.
  const fresh = item.offers.flatMap((o) =>
    o.health === 'healthy' && o.price !== null ? [o.price] : [],
  );
  const bestPrice = fresh.length ? Math.min(...fresh) : null;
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
      <ul className="mt-4 grid gap-3">
        {item.offers.map((offer, index) => (
          <OfferRow
            key={offer.id}
            offer={offer}
            index={index}
            bestPrice={bestPrice}
            itemId={item.id}
            only={only}
            busy={drop.isPending}
            onDrop={() => onDrop(offer)}
          />
        ))}
      </ul>
      <FoundOffers itemId={item.id} candidates={item.candidates} />
      <ManualSearches itemId={item.id} offerCount={item.offers.length} />
      <AddOffer itemId={item.id} />
    </section>
  );
}

type OfferRowProps = {
  offer: Offer;
  index: number;
  bestPrice: Money | null;
  itemId: string;
  only: boolean;
  busy: boolean;
  onDrop: () => void;
};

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

function OfferRow({ offer, index, bestPrice, itemId, only, busy, onDrop }: OfferRowProps) {
  const openPage = useOpenPage();
  const [typing, setTyping] = useState(false);
  const pencil = useRef<HTMLButtonElement>(null);
  const fresh = offer.health === 'healthy';

  const color = storeColors[index % storeColors.length];
  const more =
    fresh && !offer.best && offer.price !== null && bestPrice !== null
      ? offer.price - bestPrice
      : 0;

  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border p-4 transition-colors',
        offer.best ? 'border-price-down/50 bg-price-down-bg/40' : 'hover:border-foreground/25',
      )}
    >
      <span
        aria-hidden
        className="flex size-12 shrink-0 items-center justify-center rounded-2xl font-heading text-xl font-extrabold"
        style={{ color, backgroundColor: `color-mix(in oklch, ${color} 16%, transparent)` }}
      >
        {offer.store.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold">{offer.store}</span>
          {offer.best ? (
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-price-down px-2.5 text-xs font-semibold text-background">
              <Trophy className="size-3" aria-hidden />
              {t.best}
            </span>
          ) : null}
          {fresh ? null : <HealthBadge health={offer.health} />}
        </div>
        {offer.lastSeenAt ? (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {offer.manual
              ? t.manualSeen(formatRelative(offer.lastSeenAt))
              : t.seenAgo(formatRelative(offer.lastSeenAt))}
          </p>
        ) : null}
      </div>
      <div className="text-right">
        <p
          className={cn(
            'text-2xl leading-none font-bold tracking-tight tabular-nums',
            offer.best && 'text-price-down',
            !fresh && 'text-muted-foreground',
          )}
        >
          {offer.price === null ? t.noPrice : formatMoney(offer.price)}
        </p>
        {more > 0 ? (
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            {t.moreThanBest(formatMoney(more))}
          </p>
        ) : null}
      </div>
      <div className="flex items-center">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={t.setPrice(offer.store)}
                aria-expanded={typing}
                ref={pencil}
                onClick={() => setTyping((v) => !v)}
              />
            }
          >
            <Pencil />
          </TooltipTrigger>
          <TooltipContent>{t.setPrice(offer.store)}</TooltipContent>
        </Tooltip>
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
      {typing ? (
        <ManualPrice
          itemId={itemId}
          offer={offer}
          onDone={() => {
            setTyping(false);
            pencil.current?.focus();
          }}
        />
      ) : null}
    </li>
  );
}

/** A price typed by hand. A value far from the last one is asked twice: a typo must not become the history. */
function ManualPrice({
  itemId,
  offer,
  onDone,
}: {
  itemId: string;
  offer: Offer;
  onDone: () => void;
}) {
  const save = useSetOfferPrice();
  const [text, setText] = useState('');
  const [far, setFar] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const inputId = `price-${offer.id}`;

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const price = parseMoney(text);
    if (price === null) {
      setInvalid(true);
      return;
    }
    const jump = offer.price !== null && Math.abs(price - offer.price) * 100 > offer.price * 40;
    if (jump && !far) {
      setFar(true);
      return;
    }
    save.mutate(
      { id: itemId, offerId: offer.id, price },
      {
        onSuccess: () => {
          toast.success(t.priceSaved(offer.store, formatMoney(price)));
          onDone();
        },
      },
    );
  };

  const error = invalid ? t.priceInvalid : save.error ? errorText(save.error) : null;
  const warning = far && offer.price !== null ? t.priceFar(formatMoney(offer.price)) : null;

  return (
    <form
      onSubmit={onSubmit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onDone();
      }}
      className="basis-full rounded-xl bg-muted/60 p-3"
    >
      <label htmlFor={inputId} className="text-sm font-medium">
        {t.priceLabel(offer.store)}
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <Input
          id={inputId}
          autoFocus
          inputMode="decimal"
          autoComplete="off"
          placeholder="R$ 0,00"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${inputId}-hint`}
          onChange={(e) => {
            setText(e.target.value);
            setInvalid(false);
            setFar(false);
            save.reset();
          }}
          className="min-w-0 flex-1 basis-40 bg-card"
        />
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {save.isPending ? t.priceSaving : far ? t.priceConfirm : t.priceSave}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          {t.cancel}
        </Button>
      </div>
      <p
        id={`${inputId}-hint`}
        role={error || warning ? 'alert' : undefined}
        className={cn(
          'mt-2 text-xs',
          error ? 'text-destructive' : warning ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {error ?? warning ?? t.priceHint}
      </p>
    </form>
  );
}

/** Stores that block the app's search: one click opens their search page for this product, in the browser. */
function ManualSearches({ itemId, offerCount }: { itemId: string; offerCount: number }) {
  const { data } = useManualSearches(itemId, offerCount);
  const open = useOpenManualSearch();
  // Optional help: while loading, on error, or when the item is in every such store, there is nothing to show.
  if (!data?.length) return null;
  return (
    <div className="mt-3 rounded-xl border border-dashed p-3">
      <h3 className="text-sm font-medium">{t.manualSearch.title}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">{t.manualSearch.hint}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {data.map((store) => (
          <Button
            key={store.host}
            variant="outline"
            size="sm"
            disabled={open.isPending}
            onClick={() => open.mutate({ id: itemId, host: store.host })}
          >
            <ExternalLink aria-hidden />
            {t.manualSearch.open(store.store)}
          </Button>
        ))}
      </div>
    </div>
  );
}

function AddOffer({ itemId }: { itemId: string }) {
  const add = useAddOffer();
  const [url, setUrl] = useState('');
  const [priceText, setPriceText] = useState('');
  const [missing, setMissing] = useState(false);
  const [badPrice, setBadPrice] = useState(false);
  // A store the app cannot read: offer to keep it by the price the person types.
  const [manual, setManual] = useState(false);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!url.trim()) {
      setMissing(true);
      return;
    }
    const price = manual ? parseMoney(priceText) : null;
    if (manual && price === null) {
      setBadPrice(true);
      return;
    }
    add.mutate(
      { id: itemId, url: url.trim(), ...(price === null ? {} : { price }) },
      {
        onError: (e) => {
          if (errorCode(e) === 'link.not_readable') setManual(true);
        },
        onSuccess: (item) => {
          setUrl('');
          setPriceText('');
          setManual(false);
          const added = item.offers.at(-1);
          if (added?.price != null) toast.success(t.added(added.store, formatMoney(added.price)));
        },
      },
    );
  };

  const error = missing
    ? t.missing
    : badPrice
      ? t.priceInvalid
      : add.error
        ? errorCode(add.error) === 'link.not_readable'
          ? t.unreadable
          : errorText(add.error)
        : null;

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
            setManual(false);
            add.reset();
          }}
          className="min-w-0 flex-1 basis-64 bg-card"
        />
        <Button type="submit" disabled={add.isPending}>
          {add.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus />}
          {add.isPending ? t.adding : manual ? t.manualAdd : t.add}
        </Button>
      </div>
      {manual ? (
        <div className="mt-2">
          <label htmlFor="offer-price" className="text-sm font-medium">
            {t.manualPriceLabel}
          </label>
          <Input
            id="offer-price"
            autoFocus
            inputMode="decimal"
            autoComplete="off"
            placeholder="R$ 0,00"
            value={priceText}
            onChange={(e) => {
              setPriceText(e.target.value);
              setBadPrice(false);
              add.reset();
            }}
            className="mt-2 bg-card"
          />
        </div>
      ) : null}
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
