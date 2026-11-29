import { motion, stagger, type HTMLMotionProps, type Variants } from 'motion/react';

import { ease } from './ease';

// Short on purpose: every screen plays this on each visit, so it has to be done before the eye looks for the content.
const container: Variants = { hidden: {}, show: { transition: { delayChildren: stagger(0.03) } } };
const item: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.25, ease } },
};

/** Children that are `Rise` appear one after the other. Plays once, on mount. */
export function Stagger(props: HTMLMotionProps<'div'>) {
  return <motion.div variants={container} initial="hidden" animate="show" {...props} />;
}

export function Rise(props: HTMLMotionProps<'div'>) {
  return <motion.div variants={item} {...props} />;
}
