import type { Money } from './money';

/** A goal on an item; fires once when the best price enters its condition (docs/ARCHITECTURE.md, `AlertRule`). */
export type AlertRule =
  | { id: string; kind: 'below_target'; enabled: boolean; target: Money }
  | { id: string; kind: 'drop_percent'; enabled: boolean; percent: number; windowDays: number }
  | { id: string; kind: 'new_low'; enabled: boolean }
  | { id: string; kind: 'back_in_stock'; enabled: boolean };

export type AlertRuleKind = AlertRule['kind'];
