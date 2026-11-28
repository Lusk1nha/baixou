import { ArrowDownUp, Loader2, Minus, Plane, PlaneLanding, PlaneTakeoff, Plus } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import type { DateRange } from 'react-day-picker';
import { ptBR } from 'react-day-picker/locale';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { ButtonGroup, ButtonGroupText } from '@/components/ui/button-group';
import { Calendar } from '@/components/ui/calendar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  MAX_FLEX_DAYS,
  validateFlight,
  type AddFlightInput,
  type FlightInputError,
} from '@/domain';
import { formatCalendarDay } from '@/shared/format/format';
import { errorText } from '@/shared/i18n/strings';

import { useAddFlight } from '../../application/flight-queries';
import { flightsStrings as s } from '../../strings';
import { AirportPicker } from './AirportPicker';

const f = s.form;
// Calendar dates travel as `YYYY-MM-DD`; the day picker works with local midnight `Date`s.
const toDay = (date: Date) => date.toLocaleDateString('sv-SE');
const fromDay = (day: string) => new Date(`${day}T00:00:00`);

const ANY = 'any';
const timeItems = [
  { value: ANY, label: f.anyTime },
  ...Array.from({ length: 18 }, (_, i) => i + 5).map((h) => ({
    value: `${String(h).padStart(2, '0')}:00`,
    label: f.hour(h),
  })),
];

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <Field className="gap-2">
      <FieldLabel>{label}</FieldLabel>
      <ButtonGroup aria-label={label} className="w-full">
        <Button
          type="button"
          variant="outline"
          size="icon-lg"
          aria-label={f.less(label)}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          <Minus />
        </Button>
        <ButtonGroupText
          aria-live="polite"
          className="flex-1 justify-center bg-transparent font-semibold tabular-nums dark:bg-input/30"
        >
          {value}
        </ButtonGroupText>
        <Button
          type="button"
          variant="outline"
          size="icon-lg"
          aria-label={f.more(label)}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          <Plus />
        </Button>
      </ButtonGroup>
    </Field>
  );
}

function FlightForm({ onDone }: { onDone: () => void }) {
  const add = useAddFlight();
  const [today] = useState(() => toDay(new Date()));
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [roundTrip, setRoundTrip] = useState(true);
  const [range, setRange] = useState<DateRange | undefined>();
  const [flexDays, setFlexDays] = useState(0);
  const [departAfter, setDepartAfter] = useState(ANY);
  const [passengers, setPassengers] = useState(1);
  const [invalid, setInvalid] = useState<FlightInputError | null>(null);

  // Every edit clears the last complaint: the form only speaks up again on the next submit.
  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setInvalid(null);
      add.reset();
    };

  const departDate = range?.from ? toDay(range.from) : '';
  const returnDate = range?.to ? toDay(range.to) : '';
  // The picker sets both ends on the first click; until a later day is picked the return is still open.
  const picking = roundTrip && Boolean(departDate) && returnDate === departDate;
  const input: AddFlightInput = {
    origin,
    destination,
    departDate,
    returnDate: roundTrip ? returnDate : null,
    flexDays,
    departAfter: departAfter === ANY ? null : departAfter,
    passengers,
  };

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = validateFlight(input, today);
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
  const summary = departDate
    ? [
        f.summary.go(formatCalendarDay(departDate)),
        roundTrip && returnDate && !picking ? f.summary.back(formatCalendarDay(returnDate)) : null,
        f.summary.searches(flexDays * 2 + 1),
      ]
        .filter(Boolean)
        .join(' · ')
    : f.summary.none;

  const calendar = {
    locale: ptBR,
    defaultMonth: range?.from,
    startMonth: fromDay(today),
    disabled: { before: fromDay(today) },
    showOutsideDays: false,
    className:
      'bg-transparent p-0 [--cell-size:--spacing(9)] [&_.rdp-caption\\_label]:first-letter:uppercase',
  } as const;

  return (
    <form onSubmit={onSubmit} className="contents" noValidate>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-6">
        {/* On a phone the dates come right after the trip kind: they are what matters most. */}
        <FieldGroup className="gap-5 max-sm:contents">
          <FieldSet className="gap-2">
            <FieldLegend className="sr-only">{f.route}</FieldLegend>
            <div className="relative">
              <ButtonGroup orientation="vertical" className="w-full">
                <AirportPicker
                  label={f.origin}
                  icon={<PlaneTakeoff />}
                  value={origin}
                  onChange={edit(setOrigin)}
                  placeholder={f.originPlaceholder}
                  autoFocus
                />
                <AirportPicker
                  label={f.destination}
                  icon={<PlaneLanding />}
                  value={destination}
                  onChange={edit(setDestination)}
                  placeholder={f.destinationPlaceholder}
                />
              </ButtonGroup>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={f.swap}
                className="absolute top-1/2 right-9 z-10 -translate-y-1/2 rounded-full bg-popover shadow-sm transition-transform active:rotate-180 dark:bg-popover"
                onClick={() => {
                  setOrigin(destination);
                  setDestination(origin);
                  setInvalid(null);
                }}
              >
                <ArrowDownUp />
              </Button>
            </div>
            <FieldDescription className="text-xs">{f.placeHint}</FieldDescription>
          </FieldSet>

          <ToggleGroup
            aria-label={f.trip}
            value={[roundTrip ? 'round' : 'one']}
            onValueChange={(value: string[]) => {
              if (!value[0]) return;
              edit(setRoundTrip)(value[0] === 'round');
              setRange(undefined);
            }}
            spacing={1}
            className="w-full rounded-xl bg-muted p-1"
          >
            <ToggleGroupItem
              value="round"
              className="h-8 flex-1 text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs dark:aria-pressed:bg-input/60"
            >
              {f.roundTrip}
            </ToggleGroupItem>
            <ToggleGroupItem
              value="one"
              className="h-8 flex-1 text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs dark:aria-pressed:bg-input/60"
            >
              {f.oneWay}
            </ToggleGroupItem>
          </ToggleGroup>

          <Field className="gap-2 max-sm:order-4">
            <FieldLabel>{f.slack}</FieldLabel>
            <ToggleGroup
              aria-label={f.slack}
              value={[String(flexDays)]}
              onValueChange={(value: string[]) => {
                if (value[0]) edit(setFlexDays)(Number(value[0]));
              }}
              spacing={1}
              className="w-full rounded-xl bg-muted p-1"
            >
              {Array.from({ length: MAX_FLEX_DAYS + 1 }, (_, n) => (
                <ToggleGroupItem
                  key={n}
                  value={String(n)}
                  className="h-8 flex-1 text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs dark:aria-pressed:bg-input/60"
                >
                  {f.slackOption(n)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldDescription className="text-xs">{f.slackHint}</FieldDescription>
          </Field>

          <div className="grid grid-cols-2 gap-3 max-sm:order-5">
            <Stepper
              label={f.passengers}
              value={passengers}
              min={1}
              max={9}
              onChange={edit(setPassengers)}
            />
            <Field className="gap-2">
              <FieldLabel htmlFor="flight-after">{f.departAfter}</FieldLabel>
              <Select
                items={timeItems}
                value={departAfter}
                onValueChange={(value) => {
                  if (value) edit(setDepartAfter)(value);
                }}
              >
                <SelectTrigger id="flight-after" className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {timeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
        </FieldGroup>

        <Field className="gap-2 rounded-xl border p-3 max-sm:order-3 sm:w-fit">
          <FieldLabel>{f.dates}</FieldLabel>
          {roundTrip ? (
            <Calendar
              mode="range"
              selected={range}
              onSelect={edit(setRange)}
              max={60}
              {...calendar}
            />
          ) : (
            <Calendar
              mode="single"
              selected={range?.from}
              onSelect={(day) => edit(setRange)(day ? { from: day, to: day } : undefined)}
              {...calendar}
            />
          )}
          <FieldDescription className="min-h-8 max-w-63 text-xs">
            {!departDate ? f.datesHint.empty : picking ? f.datesHint.picking : null}
          </FieldDescription>
        </Field>
      </div>

      <DialogFooter className="-mx-5 -mb-5 items-center px-5 sm:justify-between">
        <div className="min-w-0 self-stretch sm:self-auto">
          {error ? (
            <FieldError className="font-medium">{error}</FieldError>
          ) : (
            <p
              className={
                departDate ? 'text-sm font-medium text-foreground' : 'text-sm text-muted-foreground'
              }
            >
              {summary}
            </p>
          )}
        </div>
        <Button type="submit" disabled={add.isPending} className="w-full sm:w-auto">
          {add.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Plane aria-hidden />}
          {add.isPending ? f.submitting : f.submit}
        </Button>
      </DialogFooter>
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
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto p-5 sm:max-w-[44rem]">
        <DialogHeader className="flex-row items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <Plane className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <DialogTitle className="text-lg">{s.add}</DialogTitle>
            <DialogDescription>{s.addHint}</DialogDescription>
          </div>
        </DialogHeader>
        <FlightForm onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
