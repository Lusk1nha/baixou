import { motion, stagger, type HTMLMotionProps, type Variants } from 'motion/react';

import { ease } from './ease';

const container: Variants = { hidden: {}, show: { transition: { delayChildren: stagger(0.06) } } };
const item: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease } },
};

/** Children that are `Rise` appear one after the other. Plays once, on mount. */
export function Stagger(props: HTMLMotionProps<'div'>) {
  return <motion.div variants={container} initial="hidden" animate="show" {...props} />;
}

export function Rise(props: HTMLMotionProps<'div'>) {
  return <motion.div variants={item} {...props} />;
}
