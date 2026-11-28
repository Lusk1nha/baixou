import type { Money } from './money';

export type AlertKind =
  | 'below_target'
  | 'drop_percent'
  | 'new_low'
  | 'back_in_stock'
  | 'item_broken'
  /** Flights only: Google says the prices turned low. `previousPrice` is how far below normal (0 if unknown). */
  | 'verdict_low';

/** An entry of the alerts feed (the outbox, as the user sees it). */
export type Alert = {
  id: string;
  itemId: string;
  itemName: string;
  store: string;
  kind: AlertKind;
  price: Money | null;
  previousPrice: Money | null;
  createdAt: string;
  seen: boolean;
  /** What `itemId` names: a product or a flight watch, so the feed links to the right screen. */
  subject: 'item' | 'flight';
};
