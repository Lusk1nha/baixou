import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useGateway } from '@/shared/gateway/use-gateway';
import { keys } from '@/shared/gateway/keys';
import type { AddItemInput } from '@/shared/gateway/types';

export function useItems() {
  const gateway = useGateway();
  return useQuery({ queryKey: keys.items, queryFn: () => gateway.listItems() });
}

export function usePreviewLink() {
  const gateway = useGateway();
  return useMutation({ mutationFn: (url: string) => gateway.previewLink(url) });
}

export function useAddItem() {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: AddItemInput) => gateway.addItem(input),
    onSuccess: (item) => {
      client.setQueryData(keys.items, (old: (typeof item)[] | undefined) => [item, ...(old ?? [])]);
      void client.invalidateQueries({ queryKey: keys.stores });
    },
  });
}
