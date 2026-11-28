import type { Alert, AlertKind } from '@/domain';

export type AlertGroup = { key: 'today' | 'yesterday' | 'week' | 'earlier'; alerts: Alert[] };

const DAY_MS = 86_400_000;

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Groups alerts (already newest first) into Today, Yesterday, This week (the last 7 days) and Earlier. */
export function groupByDay(alerts: Alert[], now = Date.now()): AlertGroup[] {
  const today = startOfDay(now);
  const yesterday = today - DAY_MS;
  const week = today - 6 * DAY_MS;
  const groups: AlertGroup[] = [
    { key: 'today', alerts: [] },
    { key: 'yesterday', alerts: [] },
    { key: 'week', alerts: [] },
    { key: 'earlier', alerts: [] },
  ];
  for (const alert of alerts) {
    const at = new Date(alert.createdAt).getTime();
    const index = at >= today ? 0 : at >= yesterday ? 1 : at >= week ? 2 : 3;
    groups[index]?.alerts.push(alert);
  }
  return groups.filter((g) => g.alerts.length > 0);
}

export const alertFilters = ['all', 'unseen', 'goals', 'drops', 'stock', 'attention'] as const;
export type AlertFilter = (typeof alertFilters)[number];

const kindsOf: Record<Exclude<AlertFilter, 'all' | 'unseen'>, readonly AlertKind[]> = {
  goals: ['below_target'],
  drops: ['drop_percent', 'new_low', 'verdict_low'],
  stock: ['back_in_stock'],
  attention: ['item_broken'],
};

export function matchesAlertFilter(alert: Alert, filter: AlertFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'unseen') return !alert.seen;
  return kindsOf[filter].includes(alert.kind);
}

export function countByAlertFilter(alerts: Alert[]): Record<AlertFilter, number> {
  return Object.fromEntries(
    alertFilters.map((f) => [f, alerts.filter((a) => matchesAlertFilter(a, f)).length]),
  ) as Record<AlertFilter, number>;
}
