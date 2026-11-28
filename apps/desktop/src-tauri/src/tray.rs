//! Tray icon (docs/ARCHITECTURE.md): the app lives here when the window is closed. On GNOME it needs the
//! AppIndicator extension; Linux indicators ignore clicks, so everything is in the menu: what needs attention, when
//! it last checked, "check now", open, quit. The icon gets a red dot while something needs attention.

use std::sync::{
    Mutex,
    atomic::{AtomicBool, Ordering},
};

use tauri::{
    App, AppHandle, Manager, Wry,
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{TrayIcon, TrayIconBuilder},
};

use crate::{background::Status, state::AppState, texts};

pub const MAIN_WINDOW: &str = "main";

/// What the menu shows now (rebuilt only when it changes) and whether the icon currently shows the dot.
pub struct TrayMenu {
    shown: Mutex<String>,
    flagged: AtomicBool,
}

/// What the tray shows besides the icon: after each scheduler run.
pub struct TrayInfo {
    pub attention: usize,
    /// Clock time (`14:32`) of the run that just ended, `None` before the first.
    pub last_run: Option<String>,
    /// Clock time of the next check due, `None` when nothing is watched.
    pub next_check: Option<String>,
    /// Up to three lines: the biggest falls of the week.
    pub drops: Vec<String>,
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

fn menu(app: &impl Manager<Wry>, info: &TrayInfo) -> tauri::Result<Menu<Wry>> {
    let line = |id: &str, text: String| MenuItem::with_id(app, id, text, false, None::<&str>);
    let attention = line("attention", texts::tray_attention_line(info.attention))?;
    let last_run = line(
        "last_run",
        texts::tray_last_run_line(info.last_run.as_deref()),
    )?;
    let next = line("next", texts::tray_next_line(info.next_check.as_deref()))?;
    let check = MenuItem::with_id(app, "check", texts::TRAY_CHECK_NOW, true, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", texts::TRAY_OPEN, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", texts::TRAY_QUIT, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&attention, &last_run, &next])?;
    if !info.drops.is_empty() {
        menu.append(&PredefinedMenuItem::separator(app)?)?;
        menu.append(&line("drops", texts::TRAY_DROPS_TITLE.to_owned())?)?;
        for (i, text) in info.drops.iter().enumerate() {
            menu.append(&line(&format!("drop{i}"), text.clone())?)?;
        }
    }
    menu.append(&PredefinedMenuItem::separator(app)?)?;
    menu.append(&check)?;
    menu.append(&open)?;
    menu.append(&PredefinedMenuItem::separator(app)?)?;
    menu.append(&quit)?;
    Ok(menu)
}

fn signature(info: &TrayInfo) -> String {
    format!(
        "{}|{:?}|{:?}|{:?}",
        info.attention, info.last_run, info.next_check, info.drops
    )
}

pub fn build(app: &App) -> tauri::Result<TrayIcon> {
    let info = TrayInfo {
        attention: 0,
        last_run: None,
        next_check: None,
        drops: Vec::new(),
    };
    let menu = menu(app, &info)?;
    app.manage(TrayMenu {
        shown: Mutex::new(signature(&info)),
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

/// Stops the background tasks and lets the current check finish (bounded).
pub async fn stop_background(app: &AppHandle) {
    if let Some(status) = app.try_state::<std::sync::Arc<Status>>() {
        status.stop();
    }
    if let Some(scheduler) = app.try_state::<crate::SchedulerHandle>() {
        let handle = scheduler.0.lock().ok().and_then(|mut h| h.take());
        if let Some(handle) = handle {
            let _ = tokio::time::timeout(std::time::Duration::from_secs(25), handle).await;
        }
    }
}

/// Quit: stop the background tasks, let the current check finish (bounded), then exit.
pub fn quit_gracefully(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        stop_background(&app).await;
        tracing::info!("quitting");
        app.exit(0);
    });
}

/// After each scheduler run: the tooltip, the menu (rebuilt only when a line changed) and the icon.
pub fn set_status(app: &AppHandle, info: &TrayInfo) {
    let Some(state) = app.try_state::<TrayMenu>() else {
        return;
    };
    let Some(tray) = app.tray_by_id("main") else {
        return;
    };
    let sig = signature(info);
    let changed = state
        .shown
        .lock()
        .is_ok_and(|mut shown| std::mem::replace(&mut *shown, sig.clone()) != sig);
    if changed && let Ok(menu) = menu(app, info) {
        let _ = tray.set_menu(Some(menu));
    }
    let _ = tray.set_tooltip(Some(texts::tray_tooltip(info.attention)));
    // The icon changes only when the state does: an indicator redraws on every `set_icon`.
    let flagged = info.attention > 0;
    if state.flagged.swap(flagged, Ordering::Relaxed) != flagged {
        let _ = tray.set_icon(Some(if flagged {
            attention_icon()
        } else {
            normal_icon()
        }));
    }
}
