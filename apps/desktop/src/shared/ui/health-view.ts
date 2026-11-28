import {
  CircleCheck,
  CirclePause,
  Clock3,
  Link2Off,
  PackageX,
  SearchX,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';

import { healthTone, needsAttention, type HealthTone, type ItemHealth } from '@/domain';
import { strings } from '@/shared/i18n/strings';

export type Tone = HealthTone;

export type HealthView = {
  label: string;
  hint: string;
  tone: Tone;
  icon: LucideIcon;
  /** Shown in the "Precisa de atenção" filter and counted in the tray badge. */
  needsAttention: boolean;
};

const icons: Record<ItemHealth, LucideIcon> = {
  healthy: CircleCheck,
  stale: Clock3,
  blocked: ShieldAlert,
  price_not_found: SearchX,
  gone: Link2Off,
  out_of_stock: PackageX,
  paused: CirclePause,
};

/** Presenter: label, hint, colour and icon per health state, so cards and pages hold no conditionals on it. */
export function healthView(health: ItemHealth): HealthView {
  return {
    ...strings.health[health],
    tone: healthTone(health),
    icon: icons[health],
    needsAttention: needsAttention(health),
  };
}

export const toneDot: Record<Tone, string> = {
  ok: 'bg-status-ok',
  warn: 'bg-status-warn',
  bad: 'bg-status-bad',
  idle: 'bg-status-idle',
};

export const toneClasses: Record<Tone, string> = {
  ok: 'bg-status-ok-bg text-status-ok',
  warn: 'bg-status-warn-bg text-status-warn',
  bad: 'bg-status-bad-bg text-status-bad',
  idle: 'bg-status-idle-bg text-status-idle',
};
