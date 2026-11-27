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

import type { ItemHealth } from '@/shared/gateway/types';
import { strings } from '@/shared/i18n/strings';

export type Tone = 'ok' | 'warn' | 'bad' | 'idle';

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

const tones: Record<ItemHealth, Tone> = {
  healthy: 'ok',
  stale: 'warn',
  blocked: 'bad',
  price_not_found: 'bad',
  gone: 'bad',
  out_of_stock: 'idle',
  paused: 'idle',
};

/** One presenter per health state, so cards and pages hold no conditionals on it. */
export function healthView(health: ItemHealth): HealthView {
  const tone = tones[health];
  return {
    ...strings.health[health],
    tone,
    icon: icons[health],
    needsAttention: tone === 'bad' || tone === 'warn',
  };
}

export const toneClasses: Record<Tone, string> = {
  ok: 'bg-status-ok-bg text-status-ok',
  warn: 'bg-status-warn-bg text-status-warn',
  bad: 'bg-status-bad-bg text-status-bad',
  idle: 'bg-status-idle-bg text-status-idle',
};
