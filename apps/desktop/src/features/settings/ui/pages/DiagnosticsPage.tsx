import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

import { Skeleton } from '@/components/ui/skeleton';
import { formatBytes, formatRelative } from '@/shared/format/format';
import { PageHeader } from '@/shared/ui/PageHeader';
import { ErrorState } from '@/shared/ui/states/ErrorState';

import { useDiagnostics } from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';

export function DiagnosticsPage() {
  const { data, isError, refetch } = useDiagnostics();
  const rows: [string, string][] = data
    ? [
        [s.diagnostics.connection, data.online ? s.diagnostics.online : s.diagnostics.offline],
        [s.diagnostics.lastRun, data.lastRunAt ? formatRelative(data.lastRunAt) : '—'],
        [s.diagnostics.nextRun, data.nextRunAt ? formatRelative(data.nextRunAt) : '—'],
        [s.diagnostics.pending, String(data.pendingAlerts)],
        [s.diagnostics.database, formatBytes(data.databaseBytes)],
      ]
    : [];

  return (
    <>
      <Link
        to="/settings"
        className="mb-5 inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {s.diagnostics.back}
      </Link>
      <PageHeader title={s.diagnostics.title} description={s.diagnostics.body} />
      {isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 tile rounded-2xl p-5 text-sm sm:grid-cols-[auto_1fr]">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
