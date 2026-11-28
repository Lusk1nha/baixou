import { describe, expect, it } from 'vitest';

import type { FlightCheck } from '@/domain';

import { chartRows } from './chart';

const fare = (price: number) => ({
  price,
  airline: 'X',
  stops: 1,
  departs: '10:00',
  arrives: '20:00',
});

describe('chartRows', () => {
  it('gives each check the chosen price and a line per departure date', () => {
    const checks: FlightCheck[] = [
      {
        at: '2026-11-28T02:00:00.000Z',
        verdict: null,
        days: [
          {
            departDate: '2027-10-01',
            returnDate: null,
            outcome: 'read',
            fare: fare(536_400),
            options: [],
          },
          {
            departDate: '2027-10-04',
            returnDate: null,
            outcome: 'read',
            fare: fare(531_400),
            options: [],
          },
        ],
      },
      {
        at: '2026-11-28T14:00:00.000Z',
        verdict: null,
        // the second date was not read in this check
        days: [
          {
            departDate: '2027-10-01',
            returnDate: null,
            outcome: 'read',
            fare: fare(520_000),
            options: [],
          },
        ],
      },
    ];
    const rows = chartRows(checks, ['2027-10-01', '2027-10-04'], null);
    expect(rows.map((r) => [r.best, r.d0, r.d1])).toEqual([
      [5364, 5364, 5314],
      [5200, 5200, null],
    ]);
  });
});
