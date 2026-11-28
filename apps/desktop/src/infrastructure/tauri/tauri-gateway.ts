import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import { z } from 'zod';

import type { Gateway } from '@/domain';

import { toItemDetail, toItemSummary, toLinkPreview } from './mappers';
import * as wire from './schemas';

/** Calls a shell command and validates its reply against the wire schema. */
async function call<T>(
  schema: z.ZodType<T>,
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  return schema.parse(await invoke(command, args));
}

/** Adapter: the `Gateway` port over the Rust core's IPC commands. Each method is invoke → validate → map. */
export function createTauriGateway(): Gateway {
  return {
    listItems: async () => (await call(z.array(wire.itemSummary), 'list_items')).map(toItemSummary),
    getItem: async (id) => toItemDetail(await call(wire.itemDetail, 'get_item', { id })),
    previewLink: async (url) =>
      toLinkPreview(await call(wire.linkPreview, 'preview_link', { url })),
    addItem: async (input) => toItemSummary(await call(wire.itemSummary, 'add_item', { input })),
    checkNow: async (id) => toItemSummary(await call(wire.itemSummary, 'check_now', { id })),
    addOffer: async (id, url, price) =>
      toItemDetail(
        await call(wire.itemDetail, 'add_offer', { id, url, priceMinor: price ?? null }),
      ),
    dropOffer: async (id, offerId) =>
      toItemDetail(await call(wire.itemDetail, 'drop_offer', { id, offerId })),
    setOfferPrice: async (id, offerId, price) =>
      toItemDetail(
        await call(wire.itemDetail, 'set_offer_price', { id, offerId, priceMinor: price }),
      ),
    setOfferShipping: async (id, offerId, shipping) =>
      toItemDetail(
        await call(wire.itemDetail, 'set_offer_shipping', { id, offerId, shippingMinor: shipping }),
      ),
    manualSearches: async (id) => call(z.array(wire.manualSearch), 'manual_searches', { id }),
    openManualSearch: async (id, host) =>
      void (await call(wire.unit, 'open_manual_search', { id, host })),
    findOffers: async (id) => toItemDetail(await call(wire.itemDetail, 'find_offers', { id })),
    acceptCandidate: async (id, candidateId) =>
      toItemDetail(await call(wire.itemDetail, 'accept_candidate', { id, candidateId })),
    rejectCandidate: async (id, candidateId) =>
      toItemDetail(await call(wire.itemDetail, 'reject_candidate', { id, candidateId })),
    setPaused: async (id, paused) => void (await call(wire.unit, 'set_paused', { id, paused })),
    archiveItem: async (id) => void (await call(wire.unit, 'archive_item', { id })),
    markBought: async (id, pricePaid) =>
      void (await call(wire.unit, 'mark_bought', { id, pricePaid })),
    updateRules: async (id, rules) => void (await call(wire.unit, 'update_rules', { id, rules })),
    listFlights: () => call(z.array(wire.flight), 'list_flights'),
    getFlight: (id) => call(wire.flightDetail, 'get_flight', { id }),
    addFlight: (input) => call(wire.flight, 'add_flight', { input }),
    archiveFlight: async (id) => void (await call(wire.unit, 'archive_flight', { id })),
    listAlerts: () => call(z.array(wire.alert), 'list_alerts'),
    markAlertsSeen: async () => void (await call(wire.unit, 'mark_alerts_seen')),
    listStores: () => call(z.array(wire.storeHealth), 'list_stores'),
    retryStore: async (host) => void (await call(wire.unit, 'retry_store', { host })),
    pauseStore: async (host) => void (await call(wire.unit, 'pause_store', { host })),
    getSettings: () => call(wire.settings, 'get_settings'),
    updateSettings: async (patch) => {
      const { telegram: _t, judge: _j, ...current } = await call(wire.settings, 'get_settings');
      return call(wire.settings, 'update_settings', { settings: { ...current, ...patch } });
    },
    connectTelegram: (token) => call(wire.telegramSetup, 'connect_telegram', { token }),
    findTelegramChat: () => call(wire.telegramSetup, 'find_telegram_chat'),
    disconnectTelegram: () => call(wire.telegramSetup, 'disconnect_telegram'),
    listJudgeModels: (endpoint, key) =>
      call(z.array(z.string()), 'list_judge_models', { endpoint, key }),
    enableJudge: (endpoint, model, key) =>
      call(wire.judgeSetup, 'enable_judge', { endpoint, model, key }),
    disableJudge: () => call(wire.judgeSetup, 'disable_judge'),
    sendTestNotification: async (channel) =>
      void (await call(wire.unit, 'send_test_notification', { channel })),
    exportBackup: () => call(z.string(), 'export_backup'),
    exportHistoryCsv: () => call(z.string(), 'export_history_csv'),
    pickBackupFile: async (label) => {
      const picked = await open({
        multiple: false,
        directory: false,
        filters: [{ name: label, extensions: ['sqlite'] }],
      });
      return typeof picked === 'string' ? picked : null;
    },
    resetApp: async () => void (await call(wire.unit, 'reset_app_data')),
    restartApp: async () => void (await call(wire.unit, 'restart_app')),
    importBackup: async (path) => void (await call(wire.unit, 'import_backup', { path })),
    clearImageCache: async () => void (await call(wire.unit, 'clear_image_cache')),
    // Raw bytes over IPC, turned into a blob address; the caller caches it (a custom URL scheme never reached the
    // handler in WebKitGTK).
    loadImage: async (itemId) => {
      const bytes = await invoke<ArrayBuffer>('product_image', { id: itemId });
      return bytes.byteLength === 0 ? null : URL.createObjectURL(new Blob([bytes]));
    },
    getDiagnostics: () => call(wire.diagnostics, 'get_diagnostics'),
    checkUpdate: () => call(wire.appUpdate.nullable(), 'check_update'),
    openUpdatePage: async () => void (await call(wire.unit, 'open_update_page')),
    installUpdate: async (onProgress) => {
      const stop = await listen<{ downloaded: number; total: number | null }>(
        'app://update-progress',
        ({ payload }) =>
          onProgress(payload.total ? Math.round((payload.downloaded / payload.total) * 100) : null),
      );
      try {
        await call(wire.unit, 'install_update');
      } finally {
        stop();
      }
    },
    openAuthorPage: async () => void (await call(wire.unit, 'open_author_page')),
    openPage: async (url) => void (await call(wire.unit, 'open_page', { url })),
    subscribe: (onChange) => {
      // The shell emits this after every committed change it made on its own (background/events.rs).
      const unlisten = listen('watch://changed', onChange);
      return () => void unlisten.then((stop) => stop());
    },
    onNavigate: (go) => {
      const unlisten = listen<string>('app://navigate', (event) => go(event.payload));
      return () => void unlisten.then((stop) => stop());
    },
    demo: null,
  };
}
