import { toast } from 'sonner';

import { formatMoney } from '@/shared/format/format';
import type { WatchItemSummary } from '@/shared/gateway/types';
import { strings } from '@/shared/i18n/strings';

import { useArchiveItem, useCheckNow, useSetPaused } from '../queries/item-queries';

/** Item actions with their feedback (toasts), shared by the list menu, the item page and Ctrl K. */
export function useItemActions() {
  const checkNow = useCheckNow();
  const setPaused = useSetPaused();
  const archive = useArchiveItem();

  return {
    checking: checkNow.isPending ? checkNow.variables : null,
    checkNow: (item: WatchItemSummary) => {
      const done = checkNow.mutateAsync(item.id).then((next) => {
        if (next.health === 'healthy' && next.price !== null) {
          return `${strings.common.checked}: ${formatMoney(next.price)}`;
        }
        throw new Error(strings.common.stillFailing);
      });
      toast.promise(done, {
        loading: strings.common.checking,
        success: (message) => message,
        error: (error: Error) => error.message,
      });
    },
    setPaused: (item: WatchItemSummary, paused: boolean) =>
      setPaused.mutate(
        { id: item.id, paused },
        { onSuccess: () => toast(paused ? strings.common.paused : strings.common.resumed) },
      ),
    archive: (item: WatchItemSummary) => archive.mutate(item.id),
  };
}
