import { Plane } from 'lucide-react';
import { toast } from 'sonner';

import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/shared/ui/states/EmptyState';
import { ErrorState } from '@/shared/ui/states/ErrorState';

import { AddFlightDialog } from '../components/AddFlightDialog';
import { FlightCard } from '../components/FlightCard';
import { useArchiveFlight, useFlights } from '../../application/flight-queries';
import { flightsStrings as s } from '../../strings';

function Toolbar({ count, hideAdd }: { count?: number; hideAdd?: boolean }) {
  return (
    <header className="flex shrink-0 items-center gap-4">
      <div className="mr-auto">
        <h1 className="text-[26px] leading-none font-medium tracking-tight">{s.title}</h1>
        {count !== undefined ? (
          <p className="mt-1.5 text-sm text-muted-foreground">{s.count(count)}</p>
        ) : null}
      </div>
      {hideAdd ? null : <AddFlightDialog />}
    </header>
  );
}

function Loading() {
  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-busy>
      {[0, 1].map((i) => (
        <div key={i} className="space-y-5 tile p-5">
          <div className="flex gap-3">
            <Skeleton className="size-9 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          </div>
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export function FlightsPage() {
  const flights = useFlights();
  // Here and not in the card: the optimistic removal unmounts the card before its callbacks would run.
  const archive = useArchiveFlight();

  let toolbar = <Toolbar />;
  let body: React.ReactNode;
  if (flights.isPending) {
    body = <Loading />;
  } else if (flights.isError) {
    body = (
      <div className="tile">
        <ErrorState onRetry={() => void flights.refetch()} />
      </div>
    );
  } else if (flights.data.length === 0) {
    toolbar = <Toolbar hideAdd />;
    body = (
      <div className="tile">
        <EmptyState icon={Plane} title={s.emptyTitle} description={s.emptyBody}>
          <AddFlightDialog />
        </EmptyState>
      </div>
    );
  } else {
    toolbar = <Toolbar count={flights.data.length} />;
    body = (
      <ul className="grid items-start gap-4 lg:grid-cols-2">
        {flights.data.map((flight) => (
          <li key={flight.id} className="flex">
            <FlightCard
              flight={flight}
              onArchive={() => archive.mutate(flight.id, { onSuccess: () => toast(s.archived) })}
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 pb-24 md:p-6">
      {toolbar}
      {body}
    </div>
  );
}
