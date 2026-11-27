import { Link2, TrendingDown } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/shared/components/PageHeader';
import { EmptyState } from '@/shared/states/EmptyState';

import { watchlistStrings as s } from '../strings';

export function WatchlistPage() {
  const [hint, setHint] = useState(false);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHint(true);
  };

  return (
    <>
      <PageHeader title={s.title} description={s.description} />
      <div className="rounded-2xl border bg-card shadow-xs">
        <EmptyState icon={TrendingDown} title={s.emptyTitle} description={s.emptyBody}>
          <form onSubmit={onSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Link2
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                aria-label={s.pasteLabel}
                placeholder={s.pastePlaceholder}
                className="h-10 pl-9"
                onChange={() => setHint(false)}
              />
            </div>
            <Button type="submit" size="lg" className="h-10 px-4">
              {s.addButton}
            </Button>
          </form>
          {hint ? <p className="mt-3 text-xs text-muted-foreground">{s.addSoon}</p> : null}
        </EmptyState>
      </div>
    </>
  );
}
