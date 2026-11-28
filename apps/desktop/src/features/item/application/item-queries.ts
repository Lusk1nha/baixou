import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useGateway } from '@/shared/application/use-gateway';
import { keys } from '@/shared/application/query-keys';
import type { AlertRule, Gateway, Money, WatchItemDetail } from '@/domain';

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
    mutationFn: ({ id, url, price }: { id: string; url: string; price?: Money }) =>
      gateway.addOffer(id, url, price),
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

/** Stores to search by hand; they change when an offer is added or dropped. */
export function useManualSearches(id: string, offerCount: number) {
  const gateway = useGateway();
  return useQuery({
    queryKey: [...keys.manualSearches(id), offerCount],
    queryFn: () => gateway.manualSearches(id),
  });
}

export function useOpenManualSearch() {
  const gateway = useGateway();
  return useMutation({
    mutationFn: ({ id, host }: { id: string; host: string }) => gateway.openManualSearch(id, host),
  });
}

/** A price typed by hand for one store. */
export function useSetOfferPrice() {
  const gateway = useGateway();
  const client = useQueryClient();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: ({ id, offerId, price }: { id: string; offerId: string; price: Money }) =>
      gateway.setOfferPrice(id, offerId, price),
    meta: { inlineError: true },
    onSuccess: (item, { id }) => {
      client.setQueryData(keys.item(id), item);
      return invalidate(id);
    },
  });
}

/** The shipping typed for one store; `null` clears it. */
export function useSetOfferShipping() {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      offerId,
      shipping,
    }: {
      id: string;
      offerId: string;
      shipping: Money | null;
    }) => gateway.setOfferShipping(id, offerId, shipping),
    meta: { inlineError: true },
    onSuccess: (item, { id }) => client.setQueryData(keys.item(id), item),
  });
}

/** Discovery (Phase 6): search other stores, then accept or discard what was found. */
function useCandidateStep<V>(
  run: (gateway: Gateway, id: string, value: V) => Promise<WatchItemDetail>,
) {
  const gateway = useGateway();
  const client = useQueryClient();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: ({ id, value }: { id: string; value: V }) => run(gateway, id, value),
    onSuccess: (item, { id }) => {
      client.setQueryData(keys.item(id), item);
      return invalidate(id);
    },
  });
}

export const useFindOffers = () => useCandidateStep<void>((gateway, id) => gateway.findOffers(id));
export const useAcceptCandidate = () =>
  useCandidateStep((gateway, id, candidateId: string) => gateway.acceptCandidate(id, candidateId));
export const useRejectCandidate = () =>
  useCandidateStep((gateway, id, candidateId: string) => gateway.rejectCandidate(id, candidateId));

export function useUpdateRules() {
  const gateway = useGateway();
  const invalidate = useInvalidateItem();
  return useMutation({
    mutationFn: ({ id, rules }: { id: string; rules: AlertRule[] }) =>
      gateway.updateRules(id, rules),
    onSuccess: (_r, { id }) => invalidate(id),
  });
}
