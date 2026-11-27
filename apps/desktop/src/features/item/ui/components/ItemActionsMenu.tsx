import { Archive, ExternalLink, MoreHorizontal, Pause, Play, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { WatchItemSummary } from '@/domain';
import { strings } from '@/shared/i18n/strings';
import { useOpenPage } from '@/shared/application/use-open-page';

import { useItemActions } from '../../application/useItemActions';

export function ItemActionsMenu({ item }: { item: WatchItemSummary }) {
  const openPage = useOpenPage();
  const actions = useItemActions();
  const paused = item.status === 'paused';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={`Ações para ${item.name}`}>
            <MoreHorizontal />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuItem onClick={() => actions.checkNow(item)}>
          <RefreshCw />
          {strings.common.checkNow}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openPage(item.url)}>
          <ExternalLink />
          {strings.common.openPage}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => actions.setPaused(item, !paused)}>
          {paused ? <Play /> : <Pause />}
          {paused ? strings.common.resume : strings.common.pause}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            actions.archive(item);
            toast(strings.common.archived);
          }}
        >
          <Archive />
          {strings.common.archive}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
