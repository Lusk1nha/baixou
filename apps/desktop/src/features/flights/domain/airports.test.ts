import { describe, expect, it } from 'vitest';

import { AIRPORTS, airportLabel, airportOf, searchAirports } from './airports';

const codes = (query: string) => searchAirports(query).map((a) => a.code);

describe('airports', () => {
  it('has each code once, three capital letters', () => {
    const all = AIRPORTS.map((a) => a.code);
    expect(new Set(all).size).toBe(all.length);
    expect(all.every((c) => /^[A-Z]{3}$/.test(c))).toBe(true);
  });

  it("finds the owner's routes however they type them", () => {
    expect(codes('calama')[0]).toBe('CJC');
    expect(codes('CJC')[0]).toBe('CJC');
    expect(codes('roma')[0]).toBe('FCO');
    expect(codes('rome')[0]).toBe('FCO');
    expect(codes('sao paulo')).toEqual(expect.arrayContaining(['GRU', 'CGH', 'VCP']));
    expect(codes('São Paulo Congonhas')).toEqual(['CGH']);
  });

  it('puts an exact code before cities that merely contain it, ignoring accents', () => {
    expect(codes('gru')[0]).toBe('GRU');
    expect(codes('brasilia')[0]).toBe('BSB');
    expect(codes('zzzz')).toEqual([]);
  });

  it('round-trips the label a watch stores', () => {
    const gru = AIRPORTS.find((a) => a.code === 'GRU');
    expect(gru && airportLabel(gru)).toBe('São Paulo (GRU)');
    expect(airportOf('São Paulo (GRU)')?.code).toBe('GRU');
    expect(airportOf('Calama')).toBeNull();
  });
});
