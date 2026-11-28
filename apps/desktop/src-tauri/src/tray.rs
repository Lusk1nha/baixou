//! Tray icon (docs/ARCHITECTURE.md): the app lives here when the window is closed. On GNOME it needs the
//! AppIndicator extension; Linux indicators ignore clicks, so everything is in the menu: what needs attention, when
//! it last checked, "check now", open, quit. The icon gets a red dot while something needs attention.

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{
    App, AppHandle, Manager, Wry,
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{TrayIcon, TrayIconBuilder},
};

use crate::{background::Status, state::AppState, texts};

pub const MAIN_WINDOW: &str = "main";

/// The menu lines that change, and whether the icon currently shows the dot.
pub struct TrayMenu {
    attention: MenuItem<Wry>,
    last_run: MenuItem<Wry>,
    flagged: AtomicBool,
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn normal_icon() -> Image<'static> {
    tauri::include_image!("icons/tray.png")
}

fn attention_icon() -> Image<'static> {
    tauri::include_image!("icons/tray-attention.png")
}

pub fn build(app: &App) -> tauri::Result<TrayIcon> {
    let attention = MenuItem::with_id(
        app,
        "attention",
        texts::tray_attention_line(0),
        false,
        None::<&str>,
    )?;
    let last_run = MenuItem::with_id(
        app,
        "last_run",
        texts::tray_last_run_line(None),
        false,
        None::<&str>,
    )?;
    let check = MenuItem::with_id(app, "check", texts::TRAY_CHECK_NOW, true, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", texts::TRAY_OPEN, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", texts::TRAY_QUIT, true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &attention,
            &last_run,
            &PredefinedMenuItem::separator(app)?,
            &check,
            &open,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;
    app.manage(TrayMenu {
        attention,
        last_run,
        flagged: AtomicBool::new(false),
    });
    TrayIconBuilder::with_id("main")
        .icon(normal_icon())
        .menu(&menu)
        .tooltip(texts::TRAY_TOOLTIP)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main_window(app),
            "check" => check_all(app),
            "quit" => quit_gracefully(app),
            _ => {}
        })
        .build(app)
}

/// "Checar agora": every watched item, one after the other, in the background (the per-store gap still applies).
fn check_all(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let Some(state) = app.try_state::<AppState>() else {
            return;
        };
        let Ok(items) = state.db.watchlist(state.now()) else {
            return;
        };
        for item in items.iter().filter(|i| i.status != "paused") {
            if state.status.is_stopping() {
                break;
            }
            // Offline: nothing was recorded and the rest would fail the same way.
            if let Err(watch::WatchError::Offline) = state.watch.check_item(&item.id).await {
                break;
            }
        }
    });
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

/// After each scheduler run: the tooltip, the two menu lines (the run's clock time is now) and the icon.
pub fn set_status(app: &AppHandle, attention: usize) {
    let Some(menu) = app.try_state::<TrayMenu>() else {
        return;
    };
    let _ = menu
        .attention
        .set_text(texts::tray_attention_line(attention));
    let _ = menu.last_run.set_text(texts::tray_last_run_line(Some(
        &jiff::ZonedDateTime::now().strftime("%H:%M").to_string(),
    )));
    let Some(tray) = app.tray_by_id("main") else {
        return;
    };
    let _ = tray.set_tooltip(Some(texts::tray_tooltip(attention)));
    // The icon changes only when the state does: an indicator redraws on every `set_icon`.
    let flagged = attention > 0;
    if menu.flagged.swap(flagged, Ordering::Relaxed) != flagged {
        let _ = tray.set_icon(Some(if flagged {
            attention_icon()
        } else {
            normal_icon()
        }));
    }
}
