import { ArrowUpDown } from 'lucide-react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { presetIdOf, sortPresets, type Sort, type SortPresetId } from '../../domain/watchlist';
import { watchlistStrings as s } from '../../strings';

/** The phone has no column headers: the common orders are one menu. */
export function SortSelect({ sort, onChange }: { sort: Sort; onChange: (sort: Sort) => void }) {
  const value = presetIdOf(sort) ?? '';
  return (
    <Select
      value={value}
      onValueChange={(id) => onChange(sortPresets.find((p) => p.id === id)?.sort ?? null)}
    >
      <SelectTrigger className="h-11 w-auto shrink-0 gap-2" aria-label={s.sort.label}>
        <ArrowUpDown className="size-4 text-muted-foreground" aria-hidden />
        <SelectValue placeholder={s.sort.label}>
          {(id: SortPresetId | '') => (id ? s.sort.presets[id] : s.sort.label)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false}>
        {sortPresets.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            {s.sort.presets[p.id]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
