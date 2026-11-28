import { motion } from 'motion/react';

/** Soft colour glow behind the welcome screens, drifting slowly; brand tokens only. */
export function Backdrop() {
  const drift = (x: number, y: number, duration: number) => ({
    animate: { x: [0, x, 0], y: [0, y, 0], scale: [1, 1.12, 1] },
    transition: { duration, repeat: Infinity, ease: 'easeInOut' as const },
  });
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        {...drift(60, 40, 9)}
        className="absolute -top-40 left-1/2 size-[42rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl"
      />
      <motion.div
        {...drift(-50, -60, 12)}
        className="absolute -right-32 -bottom-40 size-[30rem] rounded-full bg-accent blur-3xl"
      />
      <motion.div
        {...drift(40, -30, 10)}
        className="absolute -bottom-24 -left-24 size-[24rem] rounded-full bg-primary/10 blur-3xl"
      />
    </div>
  );
}
