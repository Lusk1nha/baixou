// ponytail: window.open works in the browser build only; Phase 3 replaces it with a Tauri command that
// opens the default browser and only accepts URLs already stored on an item (docs/FRONTEND.md).
export function openExternal(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}
