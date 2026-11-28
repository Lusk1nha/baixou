//! The desktop `Notifier` adapter: OS notifications through tauri-plugin-notification.

use kernel::BoxFuture;
use tauri::AppHandle;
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
    /// One OS notification with this title and body (on Linux it opens the list when clicked).
    #[cfg(target_os = "linux")]
    pub fn show(&self, title: String, body: String) -> Result<(), String> {
        self.show_alert(title, body, "/".to_owned())
    }

    /// One OS notification with this title and body.
    #[cfg(not(target_os = "linux"))]
    pub fn show(&self, title: String, body: String) -> Result<(), String> {
        use tauri_plugin_notification::NotificationExt;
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
        let mut notification = notify_rust::Notification::new();
        notification
            .appname("Baixou")
            .summary(&title)
            .body(&body)
            .action("default", "Abrir");
        if let Some(icon) = self.icon_file() {
            // GNOME ties the notification to our window and then ignores `icon`; the image hint it keeps.
            notification.icon(&icon).image_path(&icon);
        }
        let handle = notification.show().map_err(|e| e.to_string())?;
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

    /// The app icon as a file the notification daemon can read (it cannot read our binary): written once to the cache
    /// folder from the copy embedded at build time. `None` when the folder is not writable; the notification then
    /// goes out without an icon.
    #[cfg(target_os = "linux")]
    fn icon_file(&self) -> Option<String> {
        use tauri::Manager;
        let path = self.app.path().app_cache_dir().ok()?.join("icon.png");
        if !path.exists() {
            std::fs::create_dir_all(path.parent()?).ok()?;
            std::fs::write(&path, include_bytes!("../../icons/128x128.png")).ok()?;
        }
        path.to_str().map(str::to_owned)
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
