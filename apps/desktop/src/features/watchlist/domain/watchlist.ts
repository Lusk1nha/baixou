import {
  droppedThisWeek,
  isOnGoal,
  needsAttention as healthNeedsAttention,
  type WatchItemSummary,
} from '@/domain';

export const filters = ['all', 'dropping', 'goal', 'attention'] as const;
export type Filter = (typeof filters)[number];

const needsAttention = (item: WatchItemSummary) => healthNeedsAttention(item.health);

export function matchesFilter(item: WatchItemSummary, filter: Filter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'dropping':
      return droppedThisWeek(item);
    case 'goal':
      return isOnGoal(item);
    case 'attention':
      return needsAttention(item);
  }
}

export function countByFilter(items: WatchItemSummary[]): Record<Filter, number> {
  return Object.fromEntries(
    filters.map((f) => [f, items.filter((i) => matchesFilter(i, f)).length]),
  ) as Record<Filter, number>;
}

/** On goal first, then healthy, then what needs attention, then the rest. */
const listRank = (item: WatchItemSummary) => {
  if (isOnGoal(item)) return 0;
  if (item.health === 'healthy') return 1;
  if (needsAttention(item)) return 2;
  return 3;
};

/** Today's price over a week ago: below 1 is a drop. `null` when either price is missing. */
const weekRatio = (item: WatchItemSummary): number | null =>
  item.price !== null && item.weekAgoPrice ? item.price / item.weekAgoPrice : null;

/** The default order: on goal first, then the biggest weekly drops; items that need attention or are idle go last. */
export function sortForList(items: WatchItemSummary[]): WatchItemSummary[] {
  return items.toSorted(
    (a, b) => listRank(a) - listRank(b) || (weekRatio(a) ?? 1) - (weekRatio(b) ?? 1),
  );
}

export const sortKeys = ['name', 'price', 'week', 'state'] as const;
export type SortKey = (typeof sortKeys)[number];
export type SortDir = 'asc' | 'desc';
/** What the person picked; `null` is the default order (`sortForList`). */
export type Sort = { key: SortKey; dir: SortDir } | null;

/** One click on a column header: ascending, then descending, then back to the default order. */
export function nextSort(current: Sort, key: SortKey): Sort {
  if (current?.key !== key) return { key, dir: 'asc' };
  return current.dir === 'asc' ? { key, dir: 'desc' } : null;
}

/** The orders the phone offers in a menu (the table reaches them, and a few more, through its headers). */
export const sortPresets = [
  { id: 'default', sort: null },
  { id: 'name', sort: { key: 'name', dir: 'asc' } },
  { id: 'cheapest', sort: { key: 'price', dir: 'asc' } },
  { id: 'dearest', sort: { key: 'price', dir: 'desc' } },
  { id: 'drops', sort: { key: 'week', dir: 'asc' } },
  { id: 'rises', sort: { key: 'week', dir: 'desc' } },
] as const satisfies readonly { id: string; sort: Sort }[];
export type SortPresetId = (typeof sortPresets)[number]['id'];

/** The preset a sort is, if it is one. */
export function presetIdOf(sort: Sort): SortPresetId | null {
  return (
    sortPresets.find((p) => p.sort?.key === sort?.key && p.sort?.dir === sort?.dir)?.id ?? null
  );
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

/** Sorts for the list. A missing price (or no week-old price) goes last whichever way the column runs. */
export function sortItems(items: WatchItemSummary[], sort: Sort): WatchItemSummary[] {
  if (!sort) return sortForList(items);
  const sign = sort.dir === 'asc' ? 1 : -1;
  const byName = (a: WatchItemSummary, b: WatchItemSummary) => collator.compare(a.name, b.name);
  const number = (item: WatchItemSummary) => (sort.key === 'price' ? item.price : weekRatio(item));
  return items.toSorted((a, b) => {
    if (sort.key === 'name') return sign * byName(a, b);
    if (sort.key === 'state') return sign * (listRank(a) - listRank(b)) || byName(a, b);
    const [x, y] = [number(a), number(b)];
    if (x === null || y === null) return x === y ? byName(a, b) : x === null ? 1 : -1;
    return sign * (x - y) || byName(a, b);
  });
}

/** Without accents or case, so "cafe" finds "Café". */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Every word the person typed must be in the name or the store, in any order. */
export function matchesQuery(item: WatchItemSummary, query: string): boolean {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const haystack = plain(`${item.name} ${item.store}`);
  return words.every((word) => haystack.includes(word));
}

export function summaryOf(items: WatchItemSummary[]) {
  const active = items.filter((i) => i.status !== 'paused');
  return {
    watching: active.length,
    droppedThisWeek: items.filter(droppedThisWeek).length,
    onGoal: items.filter(isOnGoal).length,
  };
}

/** Goal suggestions offered when adding an item: a percentage below today's price. */
export const goalOptions = [5, 10, 15] as const;

/**
 * A product link out of what the person copied: one http(s) address, no spaces, with a path (a bare store home page
 * is not a product). `host` is shown without the leading "www.".
 */
export function copiedProductLink(text: string): { url: string; host: string } | null {
  const raw = text.trim();
  if (!raw || raw.length > 2048 || /\s/.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.pathname === '/' && !url.search) return null;
    return { url: raw, host: url.hostname.replace(/^www\./, '') };
  } catch {
    return null;
  }
}
