import type { Money } from '@/domain';

const money = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const moneyShort = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});
const whole = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const relative = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const dateTime = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
// Calendar dates (`YYYY-MM-DD`) have no time zone: read and shown in UTC so 4 Feb never becomes 3 Feb.
const calendarDay = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const calendarWeekday = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** R$ 3.379,90 */
export const formatMoney = (value: Money) => money.format(value / 100);

/** R$ 3.380, for tight spots such as chart axes. */
export const formatMoneyShort = (value: Money) => moneyShort.format(value / 100);

/** 8% (sign handled by the caller). */
export const formatPercent = (ratio: number) => percent.format(Math.abs(ratio));

export const formatDayMonth = (iso: string) => dayMonth.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatTime = (iso: string) => time.format(new Date(iso));

/** `2027-02-04` → 4 de fev. */
export const formatCalendarDay = (date: string) =>
  calendarDay.format(new Date(`${date}T00:00:00Z`));

/** `2027-02-04` → 4 fev, for tight spots such as a row of dates. */
export const formatCalendarShort = (date: string) =>
  formatCalendarDay(date).replace(' de ', ' ').replace('.', '');

/** 5.364, a price in whole reais without the symbol, where the context already says it is money. */
export const formatReais = (value: Money) => whole.format(Math.round(value / 100));

/** `2027-02-04` → qui., 4 de fev. */
export const formatCalendarWeekday = (date: string) =>
  calendarWeekday.format(new Date(`${date}T00:00:00Z`));

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

/** "há 2 horas", "ontem", "agora". */
export function formatRelative(iso: string, now = Date.now()): string {
  const diff = new Date(iso).getTime() - now;
  for (const [unit, ms] of units) {
    if (Math.abs(diff) >= ms) return relative.format(Math.trunc(diff / ms), unit);
  }
  return 'agora';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
