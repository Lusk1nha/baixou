import { describe, expect, it } from 'vitest';

import type { Alert } from '@/domain';

import { groupByDay } from './alerts';

const alert = (id: string, createdAt: string): Alert => ({
  id,
  itemId: 'i',
  itemName: 'Item',
  store: 'Loja',
  kind: 'new_low',
  price: 100,
  previousPrice: 200,
  createdAt,
  seen: false,
  subject: 'item',
});

describe('groupByDay', () => {
  it('splits into today, yesterday and earlier and drops empty groups', () => {
    const now = new Date(2026, 10, 27, 15).getTime();
    const groups = groupByDay(
      [
        alert('a', new Date(2026, 10, 27, 9).toISOString()),
        alert('b', new Date(2026, 10, 25, 9).toISOString()),
      ],
      now,
    );
    expect(groups.map((g) => [g.key, g.alerts.map((a) => a.id)])).toEqual([
      ['today', ['a']],
      ['earlier', ['b']],
    ]);
  });
});
