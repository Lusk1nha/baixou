import { Loader2 } from 'lucide-react';
import { useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

import { useResetApp } from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';
import { SettingRow } from './SettingRow';

const t = s.reset;

/** Wipes the whole install after an explicit confirmation; the app restarts into a clean first run. */
export function ResetSetting() {
  const reset = useResetApp();
  const [open, setOpen] = useState(false);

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
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.dialogTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.dialogBody}
              <span className="mt-2 block">{t.safety}</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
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
