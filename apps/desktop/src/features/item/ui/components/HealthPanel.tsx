import { CircleCheck, ExternalLink, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { formatDateTime, formatRelative } from '@/shared/format/format';
import { checkTone, type CheckTone, type WatchItemDetail } from '@/domain';
import { strings } from '@/shared/i18n/strings';
import { useOpenPage } from '@/shared/application/use-open-page';

import { readRate, recentFailures } from '../../domain/item';
import { itemStrings as s } from '../../strings';

const toneClass: Record<CheckTone, string> = {
  read: 'bg-status-ok/60',
  failed: 'bg-status-bad',
  other: 'bg-status-idle/60',
  missed: 'bg-border',
};

const legend: [CheckTone, string][] = [
  ['read', s.health.legendRead],
  ['failed', s.health.legendFailed],
  ['other', s.health.legendOther],
  ['missed', s.health.legendMissed],
];

type HealthPanelProps = { item: WatchItemDetail; onCheckNow: () => void };

export function HealthPanel({ item, onCheckNow }: HealthPanelProps) {
  const openPage = useOpenPage();
  const failures = recentFailures(item.checks);

  const { read, ran, rate } = readRate(item.checks);

  return (
    <section className="tile p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="font-medium">{s.health.title}</h2>
        {item.lastCheckedAt ? (
          <p className="text-xs text-muted-foreground">
            {s.health.lastChecked(formatRelative(item.lastCheckedAt))}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex items-end justify-between gap-4">
        <div>
          <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
            {s.health.rate}
          </p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl leading-none font-medium tracking-tight tabular-nums">
              {rate === null ? '—' : `${Math.round(rate * 100)}%`}
            </span>
            <span className="text-xs text-muted-foreground">{s.health.rateOf(read, ran)}</span>
          </p>
        </div>
      </div>

      <div className="mt-4 flex h-9 gap-[3px]" aria-label={s.health.description}>
        {item.checks.map((check) => (
          <Tooltip key={check.at}>
            <TooltipTrigger
              render={
                <span
                  className={cn(
                    'h-full flex-1 rounded-[3px] transition-opacity hover:opacity-70',
                    toneClass[checkTone(check.outcome)],
                  )}
                  aria-label={`${formatDateTime(check.at)}: ${strings.outcome[check.outcome]}`}
                />
              }
            />
            <TooltipContent>
              {formatDateTime(check.at)} · {strings.outcome[check.outcome]}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
        <span>{s.health.older}</span>
        <span>{s.health.newest}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {legend.map(([tone, label]) => (
          <span key={tone} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-[2px]', toneClass[tone])} aria-hidden />
            {label}
          </span>
        ))}
      </div>

      <h3 className="mt-5 border-t pt-4 text-sm font-medium">{s.health.recent}</h3>
      {failures.length === 0 ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <CircleCheck className="size-4 text-status-ok" aria-hidden />
          {s.health.noFailures}
        </p>
      ) : (
        <ul className="mt-2 divide-y">
          {failures.map((failure) => (
            <li
              key={failure.at}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm"
            >
              <span className="size-1.5 rounded-full bg-status-bad" aria-hidden />
              <span className="font-medium">{strings.outcome[failure.outcome]}</span>
              <span className="text-muted-foreground">
                {formatRelative(failure.at)}
                {failure.count > 1 ? ` · ${failure.count}×` : ''}
              </span>
              <span className="ml-auto flex gap-1">
                <Button size="xs" variant="ghost" onClick={onCheckNow}>
                  <RefreshCw />
                  {strings.common.retry}
                </Button>
                <Button size="xs" variant="ghost" onClick={() => openPage(item.url)}>
                  <ExternalLink />
                  {strings.common.openPage}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
