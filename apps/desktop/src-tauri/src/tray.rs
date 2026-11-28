//! Tray icon (docs/ARCHITECTURE.md): the app lives here when the window is closed. On GNOME it needs the
//! AppIndicator extension; Linux indicators ignore clicks, so everything is in the menu.

use tauri::{
    App, AppHandle, Manager,
    menu::{Menu, MenuItem},
    tray::{TrayIcon, TrayIconBuilder},
};

use crate::{background::Status, texts};

pub const MAIN_WINDOW: &str = "main";

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn build(app: &App) -> tauri::Result<TrayIcon> {
    let open = MenuItem::with_id(app, "open", texts::TRAY_OPEN, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", texts::TRAY_QUIT, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let mut builder = TrayIconBuilder::with_id("main")
        .menu(&menu)
        .tooltip(texts::TRAY_TOOLTIP)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main_window(app),
            "quit" => quit_gracefully(app),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)
}

/// Quit: stop the background tasks, let the current check finish (bounded), then exit.
pub fn quit_gracefully(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Some(status) = app.try_state::<std::sync::Arc<Status>>() {
            status.stop();
        }
        if let Some(scheduler) = app.try_state::<crate::SchedulerHandle>() {
            let handle = scheduler.0.lock().ok().and_then(|mut h| h.take());
            if let Some(handle) = handle {
                let _ = tokio::time::timeout(std::time::Duration::from_secs(25), handle).await;
            }
        }
        tracing::info!("quitting");
        app.exit(0);
    });
}

/// Updates the tooltip with how many items need attention.
pub fn set_attention(app: &AppHandle, attention: usize) {
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_tooltip(Some(texts::tray_tooltip(attention)));
    }
}
