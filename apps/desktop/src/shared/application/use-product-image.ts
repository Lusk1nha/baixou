import { useQuery } from '@tanstack/react-query';

import { keys } from './query-keys';
import { useGateway } from './use-gateway';

/** The address of an item's cached picture, loaded once and kept for the session (`null` while loading, without a
 * picture or when `id` is `null`). */
export function useProductImage(id: string | null | undefined) {
  const gateway = useGateway();
  const query = useQuery({
    queryKey: keys.image(id ?? ''),
    queryFn: () => gateway.loadImage(id ?? ''),
    enabled: Boolean(id),
    staleTime: Infinity,
    gcTime: Infinity,
  });
  return query.data ?? null;
}
