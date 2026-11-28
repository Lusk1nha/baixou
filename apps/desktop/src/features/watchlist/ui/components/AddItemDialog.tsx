import { Plus } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useUiStore } from '@/shared/state/ui';

import { watchlistStrings as s } from '../../strings';
import { AddItemBar } from './AddItemBar';

export function AddItemDialog() {
  // "Adicionar produto" from the Ctrl K palette bumps focusAddRequest: each bump opens the dialog once.
  const focusRequest = useUiStore((state) => state.focusAddRequest);
  const [seen, setSeen] = useState(focusRequest);
  const [open, setOpen] = useState(false);
  if (focusRequest !== seen) {
    setSeen(focusRequest);
    setOpen(true);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="max-md:h-11 max-md:px-4" />}>
        <Plus />
        {s.add}
      </DialogTrigger>
      <DialogContent className="gap-5 p-0 sm:max-w-lg">
        <DialogHeader className="flex-row items-center gap-3 px-5 pt-5 pr-12">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Plus className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <DialogTitle>{s.add}</DialogTitle>
            <DialogDescription>{s.addHint}</DialogDescription>
          </div>
        </DialogHeader>
        <div className="px-3 pb-3">
          <div className="overflow-hidden tile transition-colors focus-within:border-ring">
            <AddItemBar bare autoFocus onDone={() => setOpen(false)} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
