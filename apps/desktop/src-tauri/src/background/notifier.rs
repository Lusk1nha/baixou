//! The desktop `Notifier` adapter: OS notifications through tauri-plugin-notification.

use kernel::BoxFuture;
use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;
use watch::{AlertNotice, Notifier};

use crate::texts;

pub struct DesktopNotifier {
    app: AppHandle,
}

impl DesktopNotifier {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }
}

impl Notifier for DesktopNotifier {
    fn channel(&self) -> &'static str {
        "desktop"
    }

    fn send<'a>(&'a self, notice: &'a AlertNotice) -> BoxFuture<'a, Result<(), String>> {
        let (title, body) = texts::notification(notice);
        let result = self
            .app
            .notification()
            .builder()
            .title(title)
            .body(body)
            .show()
            .map_err(|e| e.to_string());
        Box::pin(async move { result })
    }
}
