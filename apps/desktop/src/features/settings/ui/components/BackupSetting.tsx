import { FolderOpen, Loader2 } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  useExportBackup,
  useExportHistoryCsv,
  useImportBackup,
  usePickBackupFile,
} from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';
import { SettingRow } from './SettingRow';

const t = s.backup;

/** Export everything to a file, or restore from one. Restoring replaces everything, so it asks twice. */
export function BackupSetting() {
  const exporter = useExportBackup();
  const csv = useExportHistoryCsv();
  const importer = useImportBackup();
  const picker = usePickBackupFile();
  const [path, setPath] = useState('');
  const [confirm, setConfirm] = useState(false);

  const onImport = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!path.trim()) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    importer.mutate(path, {
      onSuccess: () => {
        toast.success(t.imported);
        setPath('');
        setConfirm(false);
      },
    });
  };

  const onPick = () =>
    picker.mutate(t.pickerLabel, {
      onSuccess: (picked) => {
        if (!picked) return;
        setPath(picked);
        setConfirm(false);
        importer.reset();
      },
    });

  return (
    <>
      <SettingRow title={t.title} hint={t.hint}>
        <Button
          variant="outline"
          size="sm"
          disabled={exporter.isPending}
          onClick={() =>
            exporter.mutate(undefined, { onSuccess: (file) => toast.success(t.exported(file)) })
          }
        >
          {exporter.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {exporter.isPending ? t.exporting : t.export}
        </Button>
      </SettingRow>
      <SettingRow title={t.csvTitle} hint={t.csvHint}>
        <Button
          variant="outline"
          size="sm"
          disabled={csv.isPending}
          onClick={() =>
            csv.mutate(undefined, { onSuccess: (file) => toast.success(t.csvExported(file)) })
          }
        >
          {csv.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {csv.isPending ? t.csvExporting : t.csvExport}
        </Button>
      </SettingRow>
      <form onSubmit={onImport} className="py-4">
        <label htmlFor="backup-path" className="text-sm font-medium">
          {t.importLabel}
        </label>
        <p className="mt-0.5 text-sm text-muted-foreground">{t.importHint}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Input
            id="backup-path"
            autoComplete="off"
            spellCheck={false}
            placeholder={t.importPlaceholder}
            value={path}
            aria-invalid={importer.isError ? true : undefined}
            onChange={(e) => {
              setPath(e.target.value);
              setConfirm(false);
              importer.reset();
            }}
            className="min-w-0 flex-1 basis-64"
          />
          <Button type="button" variant="outline" disabled={picker.isPending} onClick={onPick}>
            <FolderOpen aria-hidden />
            {t.pick}
          </Button>
          <Button
            type="submit"
            variant={confirm ? 'destructive' : 'outline'}
            disabled={!path.trim() || importer.isPending}
          >
            {importer.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {importer.isPending ? t.importing : confirm ? t.importConfirm : t.importButton}
          </Button>
        </div>
        {importer.isError ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {t.importFailed}
          </p>
        ) : null}
      </form>
    </>
  );
}
