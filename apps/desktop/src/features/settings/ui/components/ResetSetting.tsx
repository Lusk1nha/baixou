import {
  History,
  KeyRound,
  Loader2,
  Package,
  Palette,
  Plane,
  ShieldCheck,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

import { useResetApp, useResetScope } from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';
import { SettingRow } from './SettingRow';

const t = s.reset;

/** Wipes the whole install after an explicit confirmation; the app restarts into a clean first run. */
export function ResetSetting() {
  const reset = useResetApp();
  const scope = useResetScope();
  const [open, setOpen] = useState(false);

  const goes: { icon: LucideIcon; text: string }[] = [
    { icon: Package, text: t.products(scope.products) },
    ...(scope.flights ? [{ icon: Plane, text: t.flights(scope.flights) }] : []),
    { icon: History, text: t.history },
    { icon: KeyRound, text: t.secrets },
    { icon: Palette, text: t.preferences },
  ];

  return (
    <SettingRow title={t.title} hint={t.hint}>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          // Not while it is working: closing would hide an erase in progress.
          if (reset.isPending) return;
          setOpen(next);
          if (!next) reset.reset();
        }}
      >
        <AlertDialogTrigger render={<Button variant="destructive" size="sm" />}>
          {t.button}
        </AlertDialogTrigger>
        <AlertDialogContent className="data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogMedia className="size-11 rounded-full bg-destructive/10 text-destructive">
              <TriangleAlert aria-hidden />
            </AlertDialogMedia>
            <AlertDialogTitle className="text-lg">{t.dialogTitle}</AlertDialogTitle>
            <AlertDialogDescription>{t.dialogBody}</AlertDialogDescription>
          </AlertDialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <Panel title={t.goesTitle} tone="danger" rows={goes} />
            <Panel
              title={t.staysTitle}
              tone="safe"
              rows={[
                { icon: ShieldCheck, text: t.safety },
                { icon: Undo2, text: t.undo },
              ]}
            />
          </div>

          {reset.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {t.failed}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reset.isPending}>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={reset.isPending}
              onClick={() => reset.mutate()}
            >
              {reset.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {reset.isPending ? t.working : t.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingRow>
  );
}

type Row = { icon: LucideIcon; text: string };

/** One side of the "what goes / what stays" comparison. */
function Panel({ title, tone, rows }: { title: string; tone: 'danger' | 'safe'; rows: Row[] }) {
  const danger = tone === 'danger';
  return (
    <section
      className={
        danger
          ? 'rounded-xl border border-destructive/25 bg-destructive/5 p-3.5'
          : 'rounded-xl border bg-muted/40 p-3.5'
      }
    >
      <h3
        className={`text-[11px] font-semibold tracking-wider uppercase ${
          danger ? 'text-destructive' : 'text-muted-foreground'
        }`}
      >
        {title}
      </h3>
      <ul className="mt-2.5 space-y-2.5 text-sm">
        {rows.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-2.5">
            <span
              className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md ${
                danger
                  ? 'bg-destructive/10 text-destructive'
                  : 'bg-background text-muted-foreground'
              }`}
            >
              <Icon className="size-3" aria-hidden />
            </span>
            <span className="min-w-0 leading-snug">{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
