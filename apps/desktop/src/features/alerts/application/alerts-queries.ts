import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useGateway } from '@/shared/application/use-gateway';
import { keys } from '@/shared/application/query-keys';

export function useAlerts() {
  const gateway = useGateway();
  return useQuery({ queryKey: keys.alerts, queryFn: () => gateway.listAlerts() });
}

export function useUnseenAlertCount(): number {
  const { data } = useAlerts();
  return data?.filter((a) => !a.seen).length ?? 0;
}

export function useMarkAlertsSeen() {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => gateway.markAlertsSeen(),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.alerts }),
  });
}
