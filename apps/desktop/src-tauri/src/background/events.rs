//! `EventSink` adapter (Observer): forwards domain events to the webview and wakes the notifier.

use std::sync::Arc;

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use watch::{EventSink, WatchEvent};

use super::Status;

/// The event the frontend listens to (`infrastructure/tauri`): "something changed, refresh".
pub const CHANGED: &str = "watch://changed";

/// The event that tells the webview to go to a page (`/item/<id>`), after a click on a notification.
#[cfg(target_os = "linux")]
pub const NAVIGATE: &str = "app://navigate";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Changed<'a> {
    item_id: &'a str,
    alerts: usize,
}

/// Tells the window something changed on its own for this item (a picture arrived), so it refreshes.
pub fn notify_changed(app: &AppHandle, item_id: &str) {
    if let Err(e) = app.emit(CHANGED, Changed { item_id, alerts: 0 }) {
        tracing::warn!(message = %e, "event not delivered to the window");
    }
}

pub struct TauriEvents {
    app: AppHandle,
    status: Arc<Status>,
}

impl TauriEvents {
    pub fn new(app: AppHandle, status: Arc<Status>) -> Self {
        Self { app, status }
    }
}

impl EventSink for TauriEvents {
    fn publish(&self, event: WatchEvent) {
        let (item_id, alerts) = match &event {
            WatchEvent::ItemChecked { item_id } => (item_id.as_str(), 0),
            WatchEvent::AlertsRaised { item_id, count } => {
                self.status.wake_notifier.notify_one();
                (item_id.as_str(), *count)
            }
        };
        if let Err(e) = self.app.emit(CHANGED, Changed { item_id, alerts }) {
            tracing::warn!(message = %e, "event not delivered to the window");
        }
    }
}
