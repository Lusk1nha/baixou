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

impl DesktopNotifier {
    /// One OS notification with this title and body.
    pub fn show(&self, title: String, body: String) -> Result<(), String> {
        self.app
            .notification()
            .builder()
            .title(title)
            .body(body)
            .show()
            .map_err(|e| e.to_string())
    }
}

impl DesktopNotifier {
    /// An alert that opens `path` in the app when clicked. Linux only: the notification plugin has no click callback,
    /// so this talks to the notification daemon through `notify-rust`. Elsewhere it is a plain notification.
    #[cfg(target_os = "linux")]
    fn show_alert(&self, title: String, body: String, path: String) -> Result<(), String> {
        use tauri::Emitter;
        let handle = notify_rust::Notification::new()
            .appname("Baixou")
            .summary(&title)
            .body(&body)
            .action("default", "Abrir")
            .show()
            .map_err(|e| e.to_string())?;
        let app = self.app.clone();
        // A banner that times out reports "closed" but stays in the shell's list, so keep listening past that: the
        // click may come from there. ponytail: one parked thread per notification, given up after an hour.
        std::thread::spawn(move || {
            tauri::async_runtime::block_on(async move {
                let listen = async {
                    loop {
                        let mut clicked = false;
                        let mut closed = false;
                        handle
                            .wait_for_action_async(|response| match response {
                                notify_rust::NotificationResponse::Default => clicked = true,
                                notify_rust::NotificationResponse::Action(a) => {
                                    clicked = a == "default";
                                }
                                notify_rust::NotificationResponse::Closed(_) => closed = true,
                                notify_rust::NotificationResponse::Reply(_) => {}
                            })
                            .await;
                        if clicked {
                            crate::tray::show_main_window(&app);
                            let _ = app.emit(crate::background::NAVIGATE, path.as_str());
                        }
                        if clicked || !closed {
                            break;
                        }
                    }
                };
                let _ = tokio::time::timeout(std::time::Duration::from_secs(3600), listen).await;
            });
        });
        Ok(())
    }

    #[cfg(not(target_os = "linux"))]
    fn show_alert(&self, title: String, body: String, _path: String) -> Result<(), String> {
        self.show(title, body)
    }
}

impl Notifier for DesktopNotifier {
    fn channel(&self) -> &'static str {
        "desktop"
    }

    fn send<'a>(&'a self, notice: &'a AlertNotice) -> BoxFuture<'a, Result<(), String>> {
        let (title, body) = texts::notification(notice);
        let result = self.show_alert(title, body, texts::page_path(notice));
        Box::pin(async move { result })
    }
}
