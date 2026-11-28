import { describe, expect, it } from 'vitest';

import { addDays, pickDay, validateFlight, windowLength, type FlightDay } from './flight';

const day = (date: string, price: number | null): FlightDay => ({
  departDate: date,
  returnDate: null,
  fare:
    price === null ? null : { price, airline: 'X', stops: 1, departs: '10:00', arrives: '20:00' },
  options: [],
});

describe('flight rules', () => {
  it('prefers the earliest date within the margin of the cheapest (S3: Rome, October)', () => {
    const rome = [
      day('2027-10-01', 536_400),
      day('2027-10-02', 568_000),
      day('2027-10-03', null),
      day('2027-10-04', 531_400),
    ];
    const result = pickDay(rome);
    expect(result?.pick.departDate).toBe('2027-10-01');
    expect(result?.cheapest.departDate).toBe('2027-10-04');
    // 10% more is not worth it: the cheapest wins
    expect(pickDay([day('2027-10-01', 600_000), day('2027-10-04', 531_400)])?.pick.departDate).toBe(
      '2027-10-04',
    );
    expect(pickDay([day('2027-10-01', null)])).toBeNull();
  });

  it('counts the window inclusively and adds days across months', () => {
    expect(windowLength('2027-10-01', '2027-10-07')).toBe(7);
    expect(addDays('2027-01-27', 7)).toBe('2027-02-03');
  });

  it('checks the add form', () => {
    const ok = {
      origin: 'GRU',
      destination: 'Calama',
      windowStart: '2027-02-04',
      windowEnd: '2027-02-04',
      tripDays: 6,
      departAfter: '19:00',
      passengers: 1,
    };
    expect(validateFlight(ok, '2026-11-28')).toBeNull();
    expect(validateFlight({ ...ok, destination: ' gru ' }, '2026-11-28')).toBe('same_place');
    expect(validateFlight({ ...ok, windowEnd: '2027-02-11' }, '2026-11-28')).toBe(
      'window_too_long',
    );
    expect(validateFlight({ ...ok, windowEnd: '2027-02-01' }, '2026-11-28')).toBe(
      'window_reversed',
    );
    expect(validateFlight(ok, '2027-03-01')).toBe('date_past');
    expect(validateFlight({ ...ok, tripDays: 0 }, '2026-11-28')).toBe('trip_days');
  });
});
