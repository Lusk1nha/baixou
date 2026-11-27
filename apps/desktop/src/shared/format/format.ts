import type { Money } from '@/shared/gateway/types';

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

/** R$ 3.379,90 */
export const formatMoney = (value: Money) => money.format(value / 100);

/** R$ 3.380, for tight spots such as chart axes. */
export const formatMoneyShort = (value: Money) => moneyShort.format(value / 100);

/** 8% (sign handled by the caller). */
export const formatPercent = (ratio: number) => percent.format(Math.abs(ratio));

export const formatDayMonth = (iso: string) => dayMonth.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatTime = (iso: string) => time.format(new Date(iso));

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

/** "há 2 horas", "ontem", "agora". */
export function formatRelative(iso: string, now = Date.now()): string {
  const diff = new Date(iso).getTime() - now;
  for (const [unit, ms] of units) {
    if (Math.abs(diff) >= ms) return relative.format(Math.round(diff / ms), unit);
  }
  return 'agora';
}

/** Change between two prices, as money and as a ratio of the older one. */
export function priceChange(current: Money | null, before: Money | null) {
  if (current === null || before === null || before === 0) return null;
  const amount = current - before;
  return { amount, ratio: amount / before };
}

/** Reads what a person types as a price ("3.299,90", "R$ 3299", "3299.9") into centavos. */
export function parseMoney(text: string): Money | null {
  const cleaned = text.replace(/[^\d,.]/g, '');
  if (!cleaned) return null;
  const lastSep = Math.max(cleaned.lastIndexOf(','), cleaned.lastIndexOf('.'));
  const decimals = lastSep >= 0 ? cleaned.length - lastSep - 1 : 0;
  const hasCents = lastSep >= 0 && decimals > 0 && decimals <= 2;
  const whole = (hasCents ? cleaned.slice(0, lastSep) : cleaned).replace(/[,.]/g, '');
  const cents = hasCents ? cleaned.slice(lastSep + 1).padEnd(2, '0') : '00';
  const value = Number(whole || '0') * 100 + Number(cents);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
