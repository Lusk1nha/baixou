import { describe, expect, it } from 'vitest';

import {
  addDays,
  dealOf,
  noFareReason,
  pickDay,
  validateFlight,
  windowLength,
  type FlightDay,
} from './flight';

const day = (date: string, price: number | null): FlightDay => ({
  departDate: date,
  returnDate: null,
  outcome: price === null ? 'not_found' : 'read',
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
    const result = pickDay(rome, null);
    expect(result?.pick.departDate).toBe('2027-10-01');
    expect(result?.cheapest.departDate).toBe('2027-10-04');
    // 10% more is not worth it: the cheapest wins
    expect(
      pickDay([day('2027-10-01', 600_000), day('2027-10-04', 531_400)], null)?.pick.departDate,
    ).toBe('2027-10-04');
    expect(pickDay([day('2027-10-01', null)], null)).toBeNull();
  });

  it('counts the window inclusively and adds days across months', () => {
    expect(windowLength('2027-10-01', '2027-10-07')).toBe(7);
    expect(addDays('2027-01-27', 7)).toBe('2027-02-03');
  });

  it('keeps to the wanted date even when a neighbour is cheaper, and says nothing when it has no fare', () => {
    const week = [day('2027-02-03', 250_000), day('2027-02-04', 300_000), day('2027-02-05', null)];
    const result = pickDay(week, '2027-02-04');
    expect(result?.pick.departDate).toBe('2027-02-04');
    expect(result?.cheapest.departDate).toBe('2027-02-03');
    expect(pickDay(week, '2027-02-05')).toBeNull();
  });

  it('tells a date that is not on sale yet from one with no flights (S8)', () => {
    const none = day('2027-10-04', null);
    expect(noFareReason(none, '2026-11-28')).toBe('none');
    expect(noFareReason(day('2027-12-15', null), '2026-11-28')).toBe('not_open');
    expect(noFareReason({ ...none, outcome: 'blocked' }, '2026-11-28')).toBe('blocked');
  });

  it("calls a price a deal on Google's word, or on being the lowest of the checks", () => {
    expect(dealOf(210_000, 'low', 45_000, [230_000, 210_000]).belowNormalPercent).toBe(18);
    expect(dealOf(210_000, 'high', null, [200_000, 210_000]).level).toBe('high');
    expect(dealOf(210_000, null, null, [230_000, 220_000, 210_000])).toMatchObject({
      level: 'deal',
      lowestSeen: true,
    });
    expect(dealOf(230_000, null, null, [210_000, 220_000, 230_000])).toMatchObject({
      level: null,
      aboveLowestPercent: 10,
    });
  });

  it('checks the add form', () => {
    const ok = {
      origin: 'São Paulo (GRU)',
      destination: 'Calama (CJC)',
      departDate: '2027-02-04',
      returnDate: '2027-02-10',
      flexDays: 0,
      departAfter: '19:00',
      passengers: 1,
    };
    const today = '2026-11-28';
    expect(validateFlight(ok, today)).toBeNull();
    expect(validateFlight({ ...ok, destination: ' são paulo (gru) ' }, today)).toBe('same_place');
    expect(validateFlight({ ...ok, returnDate: '2027-02-04' }, today)).toBe('return_before');
    expect(validateFlight({ ...ok, returnDate: '2027-06-01' }, today)).toBe('trip_too_long');
    expect(validateFlight({ ...ok, flexDays: 4 }, today)).toBe('flex');
    expect(validateFlight({ ...ok, returnDate: null }, today)).toBeNull();
    expect(validateFlight(ok, '2027-03-01')).toBe('date_past');
  });
});
