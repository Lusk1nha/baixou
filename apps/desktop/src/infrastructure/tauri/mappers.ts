import {
  guessCategory,
  type LinkPreview,
  type WatchItemDetail,
  type WatchItemSummary,
} from '@/domain';

import type { ItemSummaryWire, LinkPreviewWire } from './schemas';

// Wire → domain. The only additions are display concerns the backend does not own (the icon category).

export const toItemSummary = (wire: ItemSummaryWire): WatchItemSummary => ({
  ...wire,
  category: guessCategory(wire.name),
});

export const toItemDetail = (
  wire: ItemSummaryWire & Omit<WatchItemDetail, keyof WatchItemSummary>,
): WatchItemDetail => ({ ...wire, category: guessCategory(wire.name) });

export const toLinkPreview = (wire: LinkPreviewWire): LinkPreview =>
  wire.ok ? { ...wire, category: guessCategory(wire.name) } : wire;
