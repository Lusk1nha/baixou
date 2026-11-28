import { describe, expect, it } from 'vitest';

import {
  formatBytes,
  formatCalendarDay,
  formatCalendarShort,
  formatCalendarWeekday,
  formatMoney,
  formatMoneyShort,
  formatPercent,
  formatReais,
  formatRelative,
} from './format';

const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('formats centavos as BRL', () => {
    expect(formatMoney(337_990).replace(/\s/g, ' ')).toBe('R$ 3.379,90');
  });
});

describe('formatRelative', () => {
  const now = new Date('2026-11-27T12:00:00Z').getTime();

  it('says "agora" under a minute', () => {
    expect(formatRelative(new Date(now - 20_000).toISOString(), now)).toBe('agora');
  });

  it('uses hours and days', () => {
    expect(formatRelative(new Date(now - 2 * 3_600_000).toISOString(), now)).toBe('há 2 horas');
    expect(formatRelative(new Date(now - 86_400_000).toISOString(), now)).toBe('ontem');
  });
});

describe('money edge values', () => {
  it('shows one centavo and the largest watched price', () => {
    expect(plain(formatMoney(1))).toBe('R$ 0,01');
    expect(plain(formatMoney(99_999_999))).toBe('R$ 999.999,99');
    expect(plain(formatMoney(0))).toBe('R$ 0,00');
  });

  it('rounds the short forms to whole reais', () => {
    expect(plain(formatMoneyShort(337_990))).toBe('R$ 3.380');
    expect(formatReais(536_449)).toBe('5.364');
  });
});

describe('formatPercent', () => {
  it('uses a decimal comma, drops the sign and keeps one decimal at most', () => {
    expect(formatPercent(0.012)).toBe('1,2%');
    expect(formatPercent(-0.081)).toBe('8,1%');
    expect(formatPercent(0.5)).toBe('50%');
  });
});

describe('calendar dates (no time zone)', () => {
  it('never moves the day, whatever the machine time zone', () => {
    expect(formatCalendarDay('2027-02-04')).toBe('4 de fev.');
    expect(formatCalendarShort('2027-02-04')).toBe('4 fev');
    expect(formatCalendarWeekday('2027-02-04')).toBe('qui., 4 de fev.');
  });
});

describe('formatBytes', () => {
  it('uses KB under a megabyte and MB with a decimal comma above', () => {
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(1_572_864)).toBe('1,5 MB');
  });
});

describe('formatRelative boundaries', () => {
  const now = new Date('2026-11-27T12:00:00Z').getTime();
  it('never rounds up into the next unit ("há 24 horas", "há 60 minutos")', () => {
    expect(formatRelative(new Date(now - 23.8 * 3_600_000).toISOString(), now)).toBe('há 23 horas');
    expect(formatRelative(new Date(now - 59.6 * 60_000).toISOString(), now)).toBe('há 59 minutos');
  });

  it('says minutes, and talks about the future too', () => {
    expect(formatRelative(new Date(now - 5 * 60_000).toISOString(), now)).toBe('há 5 minutos');
    expect(formatRelative(new Date(now + 2 * 3_600_000).toISOString(), now)).toBe('em 2 horas');
  });
});
