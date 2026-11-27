import type { Alert } from '@/shared/gateway/types';

export type AlertGroup = { key: 'today' | 'yesterday' | 'earlier'; alerts: Alert[] };

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Groups alerts (already newest first) into Today, Yesterday and Earlier, skipping empty groups. */
export function groupByDay(alerts: Alert[], now = Date.now()): AlertGroup[] {
  const today = startOfDay(now);
  const yesterday = today - 86_400_000;
  const groups: AlertGroup[] = [
    { key: 'today', alerts: [] },
    { key: 'yesterday', alerts: [] },
    { key: 'earlier', alerts: [] },
  ];
  for (const alert of alerts) {
    const at = new Date(alert.createdAt).getTime();
    const index = at >= today ? 0 : at >= yesterday ? 1 : 2;
    groups[index]?.alerts.push(alert);
  }
  return groups.filter((g) => g.alerts.length > 0);
}
