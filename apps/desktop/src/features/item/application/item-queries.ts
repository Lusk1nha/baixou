import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useGateway } from '@/shared/application/use-gateway';
import { keys } from '@/shared/application/query-keys';
import type { AlertRule, Money } from '@/domain';

export function useItem(id: string) {
  const gateway = useGateway();
  return useQuery({ queryKey: keys.item(id), queryFn: () => gateway.getItem(id) });
}

/** Refreshes everything an item change can affect: the list, the item, stores and alerts. */
function useInvalidateItem() {
  const client = useQueryClient();
  return (id: string) =>
    Promise.all([
      client.invalidateQueries({ queryKey: keys.items }),
      client.invalidateQueries({ queryKey: keys.item(id) }),
      client.invalidateQueries({ queryKey: keys.stores }),
      client.invalidateQueries({ queryKey: keys.alerts }),
    ]);
}

export function useCheckNow() {
  const gateway = useGateway();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: (id: string) => gateway.checkNow(id),
    onSuccess: (_item, id) => invalidate(id),
  });
}

export function useSetPaused() {
  const gateway = useGateway();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: ({ id, paused }: { id: string; paused: boolean }) => gateway.setPaused(id, paused),
    onSuccess: (_r, { id }) => invalidate(id),
  });
}

export function useArchiveItem() {
  const gateway = useGateway();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: (id: string) => gateway.archiveItem(id),
    onSuccess: (_r, id) => invalidate(id),
  });
}

export function useMarkBought() {
  const gateway = useGateway();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: ({ id, price }: { id: string; price: Money }) => gateway.markBought(id, price),
    onSuccess: (_r, { id }) => invalidate(id),
  });
}

/** Adds a store to the item. The error shows next to the link field, not as a toast. */
export function useAddOffer() {
  const gateway = useGateway();
  const client = useQueryClient();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: ({ id, url }: { id: string; url: string }) => gateway.addOffer(id, url),
    meta: { inlineError: true },
    onSuccess: (item, { id }) => {
      client.setQueryData(keys.item(id), item);
      return invalidate(id);
    },
  });
}

export function useDropOffer() {
  const gateway = useGateway();
  const client = useQueryClient();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: ({ id, offerId }: { id: string; offerId: string }) =>
      gateway.dropOffer(id, offerId),
    onSuccess: (item, { id }) => {
      client.setQueryData(keys.item(id), item);
      return invalidate(id);
    },
  });
}

export function useUpdateRules() {
  const gateway = useGateway();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: ({ id, rules }: { id: string; rules: AlertRule[] }) =>
      gateway.updateRules(id, rules),
    onSuccess: (_r, { id }) => invalidate(id),
  });
}
