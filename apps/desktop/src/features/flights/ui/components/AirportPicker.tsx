import { ChevronsUpDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

import { AIRPORTS, airportLabel, airportOf, searchAirports } from '../../domain/airports';
import { flightsStrings as s } from '../../strings';

type AirportPickerProps = {
  label: string;
  icon: ReactNode;
  /** The stored label (`São Paulo (GRU)`), or empty. */
  value: string;
  onChange: (label: string) => void;
  placeholder: string;
  autoFocus?: boolean;
};

/** A place is chosen from the list, never typed: the search reads it by airport code (spike S8). */
export function AirportPicker({
  label,
  icon,
  value,
  onChange,
  placeholder,
  autoFocus,
}: AirportPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const picked = value ? airportOf(value) : null;
  const results = searchAirports(query, query ? 8 : AIRPORTS.length);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setQuery('');
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label={label}
            autoFocus={autoFocus}
            className="h-11 w-full justify-start gap-2 px-3 font-normal"
          />
        }
      >
        <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
        <span
          className={cn('min-w-0 flex-1 truncate text-left', !value && 'text-muted-foreground')}
        >
          {value || placeholder}
        </span>
        {picked ? <span className="text-xs text-muted-foreground">{picked.name}</span> : null}
        <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-72 gap-0 p-1">
        <Command shouldFilter={false} label={label}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={s.form.searchPlace}
            autoFocus
          />
          <CommandList className="max-h-64">
            <CommandEmpty>{s.form.noPlace}</CommandEmpty>
            <CommandGroup>
              {results.map((a) => (
                <CommandItem
                  key={a.code}
                  value={a.code}
                  onSelect={() => {
                    onChange(airportLabel(a));
                    setOpen(false);
                  }}
                >
                  <span className="w-10 shrink-0 font-mono text-xs font-semibold">{a.code}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {a.city}
                    <span className="text-muted-foreground"> · {a.name}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{a.country}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
