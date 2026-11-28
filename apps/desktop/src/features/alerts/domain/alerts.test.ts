import { describe, expect, it } from 'vitest';

import type { Alert } from '@/domain';

import { countByAlertFilter, groupByDay, matchesAlertFilter } from './alerts';

const alert = (id: string, createdAt: string, over: Partial<Alert> = {}): Alert => ({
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
  ...over,
});

describe('groupByDay', () => {
  it('splits into today, yesterday, this week and earlier and drops empty groups', () => {
    const now = new Date(2026, 10, 27, 15).getTime();
    const groups = groupByDay(
      [
        alert('a', new Date(2026, 10, 27, 9).toISOString()),
        alert('b', new Date(2026, 10, 25, 9).toISOString()),
        alert('c', new Date(2026, 10, 10, 9).toISOString()),
      ],
      now,
    );
    expect(groups.map((g) => [g.key, g.alerts.map((a) => a.id)])).toEqual([
      ['today', ['a']],
      ['week', ['b']],
      ['earlier', ['c']],
    ]);
  });

  it('puts yesterday apart from the rest of the week', () => {
    const now = new Date(2026, 10, 27, 15).getTime();
    const groups = groupByDay([alert('y', new Date(2026, 10, 26, 23).toISOString())], now);
    expect(groups.map((g) => g.key)).toEqual(['yesterday']);
  });
});

describe('alert filters', () => {
  const list = [
    alert('goal', '2026-11-27T10:00:00Z', { kind: 'below_target' }),
    alert('low', '2026-11-27T09:00:00Z', { kind: 'new_low', seen: true }),
    alert('drop', '2026-11-27T08:00:00Z', { kind: 'drop_percent' }),
    alert('stock', '2026-11-27T07:00:00Z', { kind: 'back_in_stock', seen: true }),
    alert('broken', '2026-11-27T06:00:00Z', { kind: 'item_broken' }),
  ];

  it('groups kinds into goals, drops (a new low is a drop), stock and attention', () => {
    const ids = (f: Parameters<typeof matchesAlertFilter>[1]) =>
      list.filter((a) => matchesAlertFilter(a, f)).map((a) => a.id);
    expect(ids('goals')).toEqual(['goal']);
    expect(ids('drops')).toEqual(['low', 'drop']);
    expect(ids('stock')).toEqual(['stock']);
    expect(ids('attention')).toEqual(['broken']);
    expect(ids('unseen')).toEqual(['goal', 'drop', 'broken']);
    expect(ids('all')).toHaveLength(5);
  });

  it('counts every filter', () => {
    expect(countByAlertFilter(list)).toEqual({
      all: 5,
      unseen: 3,
      goals: 1,
      drops: 2,
      stock: 1,
      attention: 1,
    });
  });
});
