import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useGateway } from '@/shared/application/use-gateway';
import { keys } from '@/shared/application/query-keys';
import type { AddFlightInput, FlightWatch } from '@/domain';

export function useFlights() {
  const gateway = useGateway();
  return useQuery({ queryKey: keys.flights, queryFn: () => gateway.listFlights() });
}

export function useFlight(id: string) {
  const gateway = useGateway();
  return useQuery({ queryKey: keys.flight(id), queryFn: () => gateway.getFlight(id) });
}

export function useAddFlight() {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: AddFlightInput) => gateway.addFlight(input),
    meta: { inlineError: true },
    onSuccess: (flight) =>
      client.setQueryData<FlightWatch[]>(keys.flights, (old) => [...(old ?? []), flight]),
  });
}

/** Optimistic: the card leaves at once and comes back if the backend refuses. */
export function useArchiveFlight() {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateway.archiveFlight(id),
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: keys.flights });
      const before = client.getQueryData<FlightWatch[]>(keys.flights);
      client.setQueryData<FlightWatch[]>(keys.flights, (old) => old?.filter((f) => f.id !== id));
      return { before };
    },
    onError: (_e, _id, context) => client.setQueryData(keys.flights, context?.before),
    onSettled: () => client.invalidateQueries({ queryKey: keys.flights }),
  });
}
