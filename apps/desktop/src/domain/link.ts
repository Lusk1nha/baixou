import type { Category } from './item';
import type { Money } from './money';

/** Why a pasted link could not become an item. */
export type PreviewFailure =
  | 'invalid_link'
  | 'unsupported'
  | 'blocked'
  | 'price_not_found'
  | 'gone'
  | 'out_of_stock'
  | 'network';

/** What reading a pasted link found, before anything is saved. */
export type LinkPreview =
  | {
      ok: true;
      url: string;
      name: string;
      store: string;
      host: string;
      category: Category;
      price: Money;
      suggestedTarget: Money;
    }
  | { ok: false; url: string; reason: PreviewFailure };

export type AddItemInput = { url: string; name: string; target: Money | null };
