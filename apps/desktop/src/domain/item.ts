import type { ItemHealth } from './health';
import type { Money } from './money';
import type { AlertRule } from './rules';

export type ItemStatus = 'active' | 'paused' | 'broken' | 'archived' | 'bought';

export type CheckOutcome =
  'read' | 'out_of_stock' | 'blocked' | 'price_not_found' | 'gone' | 'network' | 'suspicious';

export type Category = 'console' | 'phone' | 'headphones' | 'laptop' | 'tv' | 'reader' | 'other';

/** An item as the watchlist shows it: its best offer's price and how it moved. */
export type WatchItemSummary = {
  id: string;
  name: string;
  /** Store of the best offer ("Kabum"). */
  store: string;
  host: string;
  url: string;
  category: Category;
  status: ItemStatus;
  health: ItemHealth;
  /** Best fresh price, or the last one seen when nothing is fresh. */
  price: Money | null;
  /** The good price before the last one, for "change since last check". */
  previousPrice: Money | null;
  /** Price 7 days ago, for "change this week". */
  weekAgoPrice: Money | null;
  lowestPrice: Money | null;
  /** Target of the enabled below_target goal, if any. */
  target: Money | null;
  /** One point per day for the last 30 days; null where the price was not seen. */
  sparkline: (Money | null)[];
  lastSeenAt: string | null;
  lastCheckedAt: string | null;
  /** Stores watched for this item ("em 3 lojas"). */
  offerCount: number;
  /** A picture of the product is cached (show it with `Gateway.imageUrl`). */
  hasImage: boolean;
};

export type PricePoint = { at: string; price: Money | null };

/** One slot in the health strip: a check, or a slot where the computer was off. */
export type CheckEntry = { at: string; outcome: CheckOutcome | 'missed' };

/** One store of an item (D15): where the price is read. */
export type Offer = {
  id: string;
  store: string;
  host: string;
  url: string;
  status: 'active' | 'broken';
  health: ItemHealth;
  price: Money | null;
  lastSeenAt: string | null;
  /** Holds the item's best price (only marked when there is more than one store). */
  best: boolean;
  /** The price is one the person typed: the app does not read this store. */
  manual: boolean;
  /** Shipping the person typed for this store (0 is free); `null` when not informed. Only for comparing stores. */
  shipping: Money | null;
  /** Every read of this store, oldest first. */
  history: PricePoint[];
};

/** A store the app cannot search itself: the person opens its search page and pastes what they find. */
export type ManualSearch = { host: string; store: string };

/** How sure the matching policy is that a search result is the same product (D16). */
export type MatchVerdict = 'same' | 'probable' | 'different';

/** What the optional AI judge said about a probable result: it ticks or unticks it, never overrides a veto. */
export type Opinion = {
  verdict: 'same' | 'variant' | 'different';
  /** One line written by the model, in pt-BR. */
  reason: string;
};

/** A search result in another store, waiting for the user's verdict. */
export type Candidate = {
  id: string;
  store: string;
  url: string;
  title: string;
  price: Money | null;
  seller: string | null;
  match: MatchVerdict;
  /** Codes from the matching policy (`mpn_equal`, `inch_conflict`, …); the UI words them. */
  reasons: string[];
  /** The AI judge's opinion, on a probable result when the judge is on. */
  opinion: Opinion | null;
  /** What the person decided before about this store's probable results, on every item. */
  hostRecord: { accepted: number; rejected: number };
};

/** The item page: the summary plus its history (best price over time), checks, goals and stores. */
export type WatchItemDetail = WatchItemSummary & {
  createdAt: string;
  history: PricePoint[];
  checks: CheckEntry[];
  rules: AlertRule[];
  offers: Offer[];
  /** Pending search results, proven first. */
  candidates: Candidate[];
  /** Last search in other stores. */
  searchedAt: string | null;
};

// Item rules: facts about one item, used by every screen that shows it.

/** At or below the goal, on a fresh price. */
export const isOnGoal = (item: WatchItemSummary) =>
  item.health === 'healthy' &&
  item.price !== null &&
  item.target !== null &&
  item.price <= item.target;

export const droppedThisWeek = (item: WatchItemSummary) =>
  item.price !== null && item.weekAgoPrice !== null && item.price < item.weekAgoPrice;

/** The lowest price ever seen, with enough history for that to mean something. */
export const isLowestEver = (item: WatchItemSummary) =>
  item.health === 'healthy' &&
  item.price !== null &&
  item.price === item.lowestPrice &&
  item.sparkline.filter((p) => p !== null).length > 7;

/** Trend of the last 30 days. */
export function trendOf(item: WatchItemSummary): 'down' | 'up' | 'flat' {
  const seen = item.sparkline.filter((p) => p !== null);
  const first = seen[0];
  const last = seen.at(-1);
  if (first === undefined || last === undefined || first === last) return 'flat';
  return last < first ? 'down' : 'up';
}

/** How far the price is above the goal (negative: below it). */
export const distanceToGoal = (price: Money | null, target: Money | null) =>
  price === null || target === null ? null : price - target;

export type CheckTone = 'read' | 'failed' | 'other' | 'missed';

/** Whether a check counts as a good read, a failure, or neither. */
export function checkTone(outcome: CheckEntry['outcome']): CheckTone {
  if (outcome === 'read') return 'read';
  if (outcome === 'missed') return 'missed';
  if (outcome === 'out_of_stock' || outcome === 'suspicious') return 'other';
  return 'failed';
}
