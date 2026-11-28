import { Loader2, Plus } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { validateFlight, type AddFlightInput, type FlightInputError } from '@/domain';
import { errorText } from '@/shared/i18n/strings';

import { useAddFlight } from '../../application/flight-queries';
import { flightsStrings as s } from '../../strings';

const f = s.form;
const today = () => new Date().toLocaleDateString('sv-SE');

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function FlightForm({ onDone }: { onDone: () => void }) {
  const add = useAddFlight();
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [roundTrip, setRoundTrip] = useState(true);
  const [windowStart, setWindowStart] = useState('');
  const [windowEnd, setWindowEnd] = useState('');
  const [tripDays, setTripDays] = useState('7');
  const [departAfter, setDepartAfter] = useState('');
  const [passengers, setPassengers] = useState('1');
  const [invalid, setInvalid] = useState<FlightInputError | null>(null);

  const touched = () => {
    setInvalid(null);
    add.reset();
  };

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input: AddFlightInput = {
      origin: origin.trim(),
      destination: destination.trim(),
      windowStart,
      windowEnd: windowEnd || windowStart,
      tripDays: roundTrip ? Number(tripDays) : null,
      departAfter: departAfter || null,
      passengers: Number(passengers),
    };
    const problem = validateFlight(input, today());
    if (problem) {
      setInvalid(problem);
      return;
    }
    add.mutate(input, {
      onSuccess: () => {
        toast.success(f.added(s.route(input.origin, input.destination)));
        onDone();
      },
    });
  };

  const error = invalid ? f.errors[invalid] : add.error ? errorText(add.error) : null;

  return (
    <form onSubmit={onSubmit} onChange={touched} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="flight-origin" label={f.origin}>
          <Input
            id="flight-origin"
            autoFocus
            autoComplete="off"
            placeholder={f.originPlaceholder}
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
          />
        </Field>
        <Field id="flight-destination" label={f.destination}>
          <Input
            id="flight-destination"
            autoComplete="off"
            placeholder={f.destinationPlaceholder}
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
          />
        </Field>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">{f.placeHint}</p>

      <div
        role="radiogroup"
        aria-label={f.trip}
        className="inline-flex gap-1 rounded-xl bg-muted p-1"
      >
        {[
          { value: true, label: f.roundTrip },
          { value: false, label: f.oneWay },
        ].map((option) => (
          <Button
            key={option.label}
            type="button"
            role="radio"
            aria-checked={roundTrip === option.value}
            variant="ghost"
            className="h-8 px-3 aria-checked:bg-card aria-checked:shadow-xs"
            onClick={() => {
              setRoundTrip(option.value);
              touched();
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="flight-start" label={f.windowStart}>
          <Input
            id="flight-start"
            type="date"
            min={today()}
            value={windowStart}
            onChange={(e) => setWindowStart(e.target.value)}
          />
        </Field>
        <Field id="flight-end" label={`${f.windowEnd} (${f.optional})`}>
          <Input
            id="flight-end"
            type="date"
            min={windowStart || today()}
            value={windowEnd}
            onChange={(e) => setWindowEnd(e.target.value)}
          />
        </Field>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">{f.windowHint}</p>

      <div className="grid gap-3 sm:grid-cols-3">
        {roundTrip ? (
          <Field id="flight-days" label={f.tripDays}>
            <Input
              id="flight-days"
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={tripDays}
              onChange={(e) => setTripDays(e.target.value)}
            />
          </Field>
        ) : null}
        <Field id="flight-after" label={`${f.departAfter} (${f.optional})`}>
          <Input
            id="flight-after"
            type="time"
            value={departAfter}
            onChange={(e) => setDepartAfter(e.target.value)}
          />
        </Field>
        <Field id="flight-passengers" label={f.passengers}>
          <Input
            id="flight-passengers"
            type="number"
            inputMode="numeric"
            min={1}
            max={9}
            value={passengers}
            onChange={(e) => setPassengers(e.target.value)}
          />
        </Field>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={add.isPending}>
          {add.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {add.isPending ? f.submitting : f.submit}
        </Button>
      </div>
    </form>
  );
}

export function AddFlightDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus />
        {s.add}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{s.add}</DialogTitle>
          <DialogDescription>{s.addHint}</DialogDescription>
        </DialogHeader>
        <FlightForm onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
