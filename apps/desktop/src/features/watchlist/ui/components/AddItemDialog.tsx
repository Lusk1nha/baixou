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
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{s.add}</DialogTitle>
          <DialogDescription>{s.addHint}</DialogDescription>
        </DialogHeader>
        <AddItemBar bare autoFocus onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
