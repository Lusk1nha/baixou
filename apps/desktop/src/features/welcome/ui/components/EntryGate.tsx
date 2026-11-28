import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { strings } from '@/shared/i18n/strings';
import { ease } from '@/shared/ui/ease';
import capivaraLogo from '@/shared/ui/capivara-logo.png';

import { useIntroStore } from '../../application/intro-store';
import { greeting } from '../../domain/greeting';
import { welcomeStrings } from '../../strings';
import { AuthorCredit } from './AuthorCredit';
import { Backdrop } from './Backdrop';
import { Intro } from './Intro';

/** How long the logo is alone on screen before the way in appears. */
const REVEAL_MS = 1000;

type Phase = 'login' | 'intro' | 'app';

/** Opens the app on a welcome screen; the very first time it is followed by the tour. No real login (D6). */
export function EntryGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('login');
  const { seen, markSeen } = useIntroStore();

  if (phase === 'app') return children;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-background">
      <Backdrop />
      <AnimatePresence mode="wait">
        {phase === 'login' ? (
          <Login key="login" onEnter={() => setPhase(seen ? 'app' : 'intro')} />
        ) : (
          <Intro
            key="intro"
            onDone={() => {
              markSeen();
              setPhase('app');
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function Login({ onEnter }: { onEnter: () => void }) {
  const { seen, name } = useIntroStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => (seen ? onEnter() : setReady(true)), REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [seen, onEnter]);
  const text = welcomeStrings.login;

  // Enter works without the button holding the focus (which would draw its focus ring as soon as the screen opens).
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) onEnter();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, onEnter]);

  return (
    <motion.main
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease }}
      className="relative flex h-full flex-col items-center justify-center gap-6 px-6 text-center"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.5, rotate: -12 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 160, damping: 12 }}
      >
        <motion.img
          src={capivaraLogo}
          alt=""
          draggable={false}
          animate={{ y: [0, -10, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          className="size-28 select-none"
        />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.6, ease }}
        className="space-y-3"
      >
        <h1 className="font-heading text-5xl font-extrabold tracking-tight">{strings.appName}</h1>
        <p className="text-lg text-muted-foreground">
          {seen ? (
            <span className="font-medium text-primary">
              {greeting(name, new Date().getHours())}
            </span>
          ) : (
            <>
              {text.greeting}{' '}
              <span className="font-medium text-primary">{text.greetingAccent}</span>
            </>
          )}
        </p>
      </motion.div>

      <div className="flex h-24 flex-col items-center justify-start gap-4">
        {ready ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease }}
            className="flex flex-col items-center gap-4"
          >
            <Button size="lg" onClick={onEnter} className="h-11 gap-2 px-8 text-base">
              {text.enter}
              <ArrowRight aria-hidden />
            </Button>
            <p className="text-sm text-muted-foreground">{text.privacy}</p>
          </motion.div>
        ) : (
          <div
            role="progressbar"
            aria-label={text.loading}
            className="mt-4 h-1.5 w-44 overflow-hidden rounded-full bg-border"
          >
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: REVEAL_MS / 1000, ease: 'easeInOut' }}
              className="h-full rounded-full bg-primary"
            />
          </div>
        )}
      </div>

      <AuthorCredit className="absolute inset-x-0 bottom-6" />
    </motion.main>
  );
}
