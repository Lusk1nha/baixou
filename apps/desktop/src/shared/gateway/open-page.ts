import { invoke, isTauri } from '@tauri-apps/api/core';

/**
 * Opens a store page in the default browser. In the desktop app the shell only accepts links already stored on an
 * item or just previewed (docs/FRONTEND.md); the browser build opens a new tab.
 */
export function openPage(url: string) {
  if (isTauri()) {
    void invoke('open_page', { url });
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
