/** Integer minor units (centavos) of BRL. Never floats (docs/ARCHITECTURE.md). */
export type Money = number;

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
