import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useGateway } from '@/shared/application/use-gateway';
import { keys } from '@/shared/application/query-keys';
import type { Gateway, JudgeSetup, NotificationChannel, Settings, TelegramSetup } from '@/domain';

export function useSettings() {
  const gateway = useGateway();
  return useQuery({ queryKey: keys.settings, queryFn: () => gateway.getSettings() });
}

export function useUpdateSettings() {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => gateway.updateSettings(patch),
    // optimistic: a switch flips at once and rolls back if saving fails
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: keys.settings });
      const before = client.getQueryData<Settings>(keys.settings);
      if (before) client.setQueryData(keys.settings, { ...before, ...patch });
      return { before };
    },
    onError: (_e, _p, context) => {
      if (context?.before) client.setQueryData(keys.settings, context.before);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['manual-searches'] });
      return client.invalidateQueries({ queryKey: keys.settings });
    },
  });
}

/** Telegram setup steps. Their errors are shown inside the setup card, not as a toast. */
function useTelegramStep<V>(run: (gateway: Gateway, value: V) => Promise<TelegramSetup>) {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => run(gateway, value),
    meta: { inlineError: true },
    onSuccess: (telegram) => {
      client.setQueryData<Settings>(keys.settings, (s) => (s ? { ...s, telegram } : s));
    },
  });
}

export const useConnectTelegram = () =>
  useTelegramStep((gateway, token: string) => gateway.connectTelegram(token));
export const useFindTelegramChat = () =>
  useTelegramStep<void>((gateway) => gateway.findTelegramChat());
export const useDisconnectTelegram = () =>
  useTelegramStep<void>((gateway) => gateway.disconnectTelegram());

/** AI judge setup: listing the models is a plain mutation (nothing saved yet); errors stay in the card. */
export function useJudgeModels() {
  const gateway = useGateway();
  return useMutation({
    mutationFn: ({ endpoint, key }: { endpoint: string; key: string }) =>
      gateway.listJudgeModels(endpoint, key),
    meta: { inlineError: true },
  });
}

function useJudgeStep<V>(run: (gateway: Gateway, value: V) => Promise<JudgeSetup>) {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => run(gateway, value),
    meta: { inlineError: true },
    onSuccess: (judge) => {
      client.setQueryData<Settings>(keys.settings, (s) => (s ? { ...s, judge } : s));
    },
  });
}

export const useEnableJudge = () =>
  useJudgeStep((gateway, v: { endpoint: string; model: string; key: string }) =>
    gateway.enableJudge(v.endpoint, v.model, v.key),
  );
export const useDisableJudge = () => useJudgeStep<void>((gateway) => gateway.disableJudge());

export function useSendTestNotification() {
  const gateway = useGateway();
  return useMutation({
    mutationFn: (channel: NotificationChannel) => gateway.sendTestNotification(channel),
  });
}

export function useStores() {
  const gateway = useGateway();
  return useQuery({ queryKey: keys.stores, queryFn: () => gateway.listStores() });
}

export function useStoreAction() {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ host, action }: { host: string; action: 'retry' | 'pause' }) =>
      action === 'retry' ? gateway.retryStore(host) : gateway.pauseStore(host),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.stores }),
  });
}

export function useDiagnostics() {
  const gateway = useGateway();
  return useQuery({
    queryKey: keys.diagnostics,
    queryFn: () => gateway.getDiagnostics(),
    refetchInterval: 60_000,
  });
}

/** Writes a backup file; returns where it went. */
export function useExportBackup() {
  const gateway = useGateway();
  return useMutation({ mutationFn: () => gateway.exportBackup() });
}

/** Writes the price history as a spreadsheet file; returns where it went. */
export function useExportHistoryCsv() {
  const gateway = useGateway();
  return useMutation({ mutationFn: () => gateway.exportHistoryCsv() });
}

/** What a reset would erase, for the confirmation dialog. Shares the lists' cache; `undefined` while it loads. */
export function useResetScope() {
  const gateway = useGateway();
  const items = useQuery({ queryKey: keys.items, queryFn: () => gateway.listItems() });
  const flights = useQuery({ queryKey: keys.flights, queryFn: () => gateway.listFlights() });
  return { products: items.data?.length, flights: flights.data?.length };
}

/**
 * "Apagar tudo": the app empties its data, then what the webview keeps (theme, colour, name, tour, dismissed update)
 * goes too, and the app restarts into a clean first run. The promise settles only if something failed.
 */
export function useResetApp() {
  const gateway = useGateway();
  return useMutation({
    mutationFn: async () => {
      await gateway.resetApp();
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {
        // storage unavailable: nothing to forget
      }
      await gateway.restartApp();
    },
    meta: { inlineError: true },
  });
}

/** Opens the system file picker; the result is the chosen path, or null if the person cancelled. */
export function usePickBackupFile() {
  const gateway = useGateway();
  return useMutation({
    mutationFn: (label: string) => gateway.pickBackupFile(label),
    meta: { inlineError: true },
  });
}

/** Restores a backup: everything on screen is read again afterwards. */
export function useImportBackup() {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => gateway.importBackup(path),
    meta: { inlineError: true },
    onSuccess: () => client.invalidateQueries(),
  });
}

/** Empties the product picture cache; the list shows the icons again until the pictures come back (if still on). */
export function useClearImages() {
  const gateway = useGateway();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => gateway.clearImageCache(),
    onSuccess: () => {
      client.removeQueries({ queryKey: ['image'] });
      return Promise.all([
        client.invalidateQueries({ queryKey: keys.diagnostics }),
        client.invalidateQueries({ queryKey: keys.items }),
        client.invalidateQueries({ queryKey: ['item'] }),
      ]);
    },
  });
}

/** Demo data controls, present only when the app runs on the fake backend. */
export function useDemoControls() {
  return useGateway().demo;
}
