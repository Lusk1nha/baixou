import { useNavigate } from '@tanstack/react-router';
import { ShoppingBag } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatMoney } from '@/shared/format/format';
import { type Money, parseMoney } from '@/domain';
import { strings } from '@/shared/i18n/strings';

import { useMarkBought } from '../../application/item-queries';
import { itemStrings as s } from '../../strings';

export function MarkBoughtDialog({
  itemId,
  price,
  triggerClassName,
}: {
  itemId: string;
  price: Money | null;
  triggerClassName?: string;
}) {
  const markBought = useMarkBought();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(price === null ? '' : formatMoney(price));
  const [error, setError] = useState(false);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = parseMoney(text);
    if (value === null) {
      setError(true);
      return;
    }
    markBought.mutate(
      { id: itemId, price: value },
      {
        onSuccess: () => {
          toast.success(s.bought.done(formatMoney(value)));
          setOpen(false);
          void navigate({ to: '/' });
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="secondary" className={triggerClassName}>
            <ShoppingBag />
            <span className="sm:hidden">{s.bought.short}</span>
            <span className="max-sm:hidden">{strings.common.markBought}</span>
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>{s.bought.title}</DialogTitle>
            <DialogDescription>{s.bought.description}</DialogDescription>
          </DialogHeader>
          <div className="my-5 space-y-1.5">
            <Label htmlFor="price-paid">{s.bought.priceLabel}</Label>
            <Input
              id="price-paid"
              autoFocus
              inputMode="decimal"
              aria-invalid={error}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(false);
              }}
              className="tabular-nums"
            />
            {error ? <p className="text-xs text-destructive">{s.bought.invalid}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {strings.common.cancel}
            </Button>
            <Button type="submit" disabled={markBought.isPending}>
              {s.bought.confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
