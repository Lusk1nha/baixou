import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  Handshake,
  Link2,
  Lock,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ease } from '@/shared/ui/ease';
import capivaraLogo from '@/shared/ui/capivara-logo.png';

import { welcomeStrings } from '../../strings';
import { AuthorCredit } from './AuthorCredit';
import { LookStep, NameStep, SystemStep } from './SetupSteps';

const text = welcomeStrings.intro;
const stepIcons = [Link2, Target, Eye];
const pointIcons = [Handshake, ShieldCheck, Lock];

type Page = { key: string; title: string; body: string; content?: ReactNode };

export function Intro({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const next = () => (step === pages.length - 1 ? onDone() : setStep(step + 1));
  const back = () => setStep(Math.max(0, step - 1));

  const pages: Page[] = [
    { key: 'name', ...text.name, content: <NameStep onEnter={next} /> },
    { key: 'look', ...text.look, content: <LookStep /> },
    { key: 'system', ...text.system, content: <SystemStep /> },
    ...text.slides.map((slide, i) => ({
      key: slide.title,
      title: slide.title,
      body: slide.body,
      content: (
        <>
          {i === 0 ? <Hero /> : null}
          {'steps' in slide ? <Rows rows={slide.steps} icons={stepIcons} numbered /> : null}
          {'points' in slide ? <Rows rows={slide.points} icons={pointIcons} /> : null}
        </>
      ),
    })),
  ];
  const page = pages[step];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return; // typing a name: arrows and Esc are the field's
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
      else if (e.key === 'Escape') onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!page) return null;
  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, ease }}
      className="relative mx-auto flex h-full max-w-xl flex-col px-6 py-8"
    >
      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={onDone}>
          {text.skip}
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.section
            key={page.key}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.3, ease }}
            className="space-y-8 py-2"
          >
            <header className="space-y-2 text-center">
              <h1 className="font-heading text-3xl font-extrabold tracking-tight">{page.title}</h1>
              <p className="text-muted-foreground">{page.body}</p>
            </header>
            {page.content}
          </motion.section>
        </AnimatePresence>
      </div>

      <footer className="flex items-center justify-between pt-6">
        <Button variant="ghost" onClick={back} className={step === 0 ? 'invisible' : ''}>
          <ArrowLeft aria-hidden />
          {text.back}
        </Button>
        <div role="img" aria-label={text.progress(step + 1, pages.length)} className="flex gap-2">
          {pages.map((p, i) => (
            <span
              key={p.key}
              className={`h-2 rounded-full transition-all duration-300 ${
                i === step ? 'w-6 bg-primary' : 'w-2 bg-border'
              }`}
            />
          ))}
        </div>
        <Button onClick={next}>
          {step === pages.length - 1 ? text.start : text.next}
          <ArrowRight aria-hidden />
        </Button>
      </footer>
      <AuthorCredit className="pt-5 text-center" />
    </motion.main>
  );
}

/** The mascot with a price tag that drops: says what the app does before any word is read. */
function Hero() {
  return (
    <div className="relative mx-auto w-fit">
      <motion.img
        src={capivaraLogo}
        alt=""
        draggable={false}
        initial={{ scale: 0.6, rotate: -10, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1, y: [0, -8, 0] }}
        transition={{
          scale: { type: 'spring', stiffness: 160, damping: 12 },
          rotate: { type: 'spring', stiffness: 160, damping: 12 },
          y: { duration: 3, repeat: Infinity, ease: 'easeInOut' },
        }}
        className="size-32 shadow-2xl select-none"
      />
      <motion.div
        initial={{ opacity: 0, y: -30, rotate: 8 }}
        animate={{ opacity: 1, y: 0, rotate: -3 }}
        transition={{ delay: 0.6, type: 'spring', stiffness: 200, damping: 10 }}
        className="absolute -right-24 -bottom-3 rounded-xl border bg-card px-3 py-2 text-left shadow-lg"
      >
        <p className="text-xs text-muted-foreground tabular-nums line-through">R$ 3.499</p>
        <p className="text-base font-bold text-primary tabular-nums">R$ 2.999</p>
      </motion.div>
    </div>
  );
}

type Row = { title: string; body: string };

function Rows({
  rows,
  icons,
  numbered = false,
}: {
  rows: readonly Row[];
  icons: typeof stepIcons;
  numbered?: boolean;
}) {
  return (
    <ul className="space-y-3">
      {rows.map((row, i) => {
        const Icon = icons[i] ?? Eye;
        return (
          <motion.li
            key={row.title}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            whileHover={{ scale: 1.02 }}
            transition={{ delay: 0.1 + i * 0.12, type: 'spring', stiffness: 220, damping: 20 }}
            className="flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm"
          >
            <motion.span
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.25 + i * 0.12, type: 'spring', stiffness: 300, damping: 12 }}
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"
            >
              <Icon className="size-5" aria-hidden />
            </motion.span>
            <div className="min-w-0">
              <p className="font-medium">
                {numbered ? <span className="mr-2 text-primary">{i + 1}.</span> : null}
                {row.title}
              </p>
              <p className="text-sm text-muted-foreground">{row.body}</p>
            </div>
          </motion.li>
        );
      })}
    </ul>
  );
}
