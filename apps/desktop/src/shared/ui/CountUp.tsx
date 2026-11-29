import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect } from 'react';

import { ease } from './ease';

/** A number that rolls up to `value` on mount and whenever it changes. */
export function CountUp({
  value,
  format = (n) => String(Math.round(n)),
  duration = 0.45,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}) {
  const still = useReducedMotion();
  const raw = useMotionValue(still ? value : 0);
  const text = useTransform(raw, format);

  useEffect(() => {
    if (still) {
      raw.set(value);
      return;
    }
    const controls = animate(raw, value, { duration, ease });
    return () => controls.stop();
  }, [value, raw, duration, still]);

  return <motion.span>{text}</motion.span>;
}
