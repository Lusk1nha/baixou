import { Archive, ExternalLink, MoreHorizontal, Pause, Play, RefreshCw } from 'lucide-react';
import { Fragment, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { WatchItemSummary } from '@/domain';
import { strings } from '@/shared/i18n/strings';
import { cn } from '@/lib/utils';
import { useMediaQuery } from '@/shared/application/use-media-query';
import { useOpenPage } from '@/shared/application/use-open-page';

import { useItemActions } from '../../application/useItemActions';

type Props = {
  item: WatchItemSummary;
  /** `manage`: only what changes the item's life (pause, archive), for screens that already show check and open. */
  scope?: 'all' | 'manage';
  /** A visible outlined button instead of the quiet ghost icon. */
  outlined?: boolean;
  className?: string;
};

export function ItemActionsMenu({ item, scope = 'all', outlined, className }: Props) {
  const openPage = useOpenPage();
  const actions = useItemActions();
  const paused = item.status === 'paused';
  const phone = useMediaQuery('(max-width: 767px)');
  const [open, setOpen] = useState(false);

  const all = [
    { icon: RefreshCw, label: strings.common.checkNow, run: () => actions.checkNow(item) },
    { icon: ExternalLink, label: strings.common.openPage, run: () => openPage(item.url) },
    {
      icon: paused ? Play : Pause,
      label: paused ? strings.common.resume : strings.common.pause,
      run: () => actions.setPaused(item, !paused),
    },
    {
      icon: Archive,
      label: strings.common.archive,
      run: () => {
        actions.archive(item);
        toast(strings.common.archived);
      },
    },
  ];

  const list = scope === 'manage' ? all.slice(2) : all;
  const trigger = (extra?: string) => cn(outlined ? 'border-border' : '', className, extra);

  if (phone) {
    return (
      <>
        <Button
          variant={outlined ? 'outline' : 'ghost'}
          size={outlined ? 'icon-lg' : 'icon-sm'}
          aria-label={strings.common.actionsFor(item.name)}
          className={trigger(outlined ? '' : 'relative after:absolute after:-inset-2.5')}
          onClick={() => setOpen(true)}
        >
          <MoreHorizontal />
        </Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" className="rounded-t-2xl pb-[env(safe-area-inset-bottom)]">
            <SheetHeader>
              <SheetTitle className="line-clamp-2">{item.name}</SheetTitle>
              <SheetDescription className="sr-only">Ações do item</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col px-2 pb-3">
              {list.map(({ icon: Icon, label, run }) => (
                <Button
                  key={label}
                  variant="ghost"
                  className="h-12 justify-start gap-3 px-3 text-base"
                  onClick={() => {
                    setOpen(false);
                    run();
                  }}
                >
                  <Icon className="size-5" />
                  {label}
                </Button>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant={outlined ? 'outline' : 'ghost'}
            size={outlined ? 'icon-lg' : 'icon-sm'}
            aria-label={strings.common.actionsFor(item.name)}
            className={trigger()}
          >
            <MoreHorizontal />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-48">
        {list.map(({ icon: Icon, label, run }, i) => (
          <Fragment key={label}>
            {scope === 'all' && i === 2 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem onClick={run}>
              <Icon />
              {label}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
