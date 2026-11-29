//! Composition root of the desktop app: builds every adapter once, injects them into the `Watch` facade, starts the
//! background tasks and the tray, and exposes use cases and queries as IPC commands (`commands/`).

mod background;
mod commands;
mod desktop_entry;
mod error;
mod logs;
mod state;
mod texts;
mod tray;

use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
};

use kernel::{Clock, SystemClock};
use source_flights::GoogleFlights;
use source_store::{StoreSource, TcpProbe};
use storage_sqlite::Database;
use tauri::{Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use watch::{Polite, Ports, Watch};

use background::{Status, TauriEvents};
use commands::{
    alerts, flights, items, pages, settings,
    settings::{PelandoSwitch, SavedJudge},
    stores, update,
};
use state::AppState;

/// Started by the OS at login: stay in the tray.
const HIDDEN_ARG: &str = "--hidden";

/// The scheduler task, awaited on quit so the current check finishes.
pub struct SchedulerHandle(pub Mutex<Option<tauri::async_runtime::JoinHandle<()>>>);

fn data_dir(app: &tauri::App) -> Result<PathBuf, Box<dyn std::error::Error>> {
    // BAIXOU_DATA_DIR overrides the OS location for dev runs and tests (docs/ENVIRONMENT.md).
    match std::env::var_os("BAIXOU_DATA_DIR") {
        Some(dir) => Ok(PathBuf::from(dir)),
        None => Ok(app.path().app_data_dir()?),
    }
}

/// Wires the adapters behind the ports and starts the background tasks.
fn compose(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let dir = data_dir(app)?;
    app.manage(logs::init(&dir));
    tracing::info!(
        version = env!("CARGO_PKG_VERSION"),
        data_dir = %dir.display(),
        dmabuf_off = std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_some(),
        "starting"
    );
    desktop_entry::install_for_appimage();
    let db = Arc::new(Database::open(&dir.join("baixou.sqlite"))?);
    let clock: Arc<dyn Clock> = Arc::new(SystemClock);
    let status = Arc::new(Status::new());
    let watch = Arc::new(Watch::new(Ports {
        storage: db.clone(),
        source: Arc::new(Polite::new(PelandoSwitch::new(
            StoreSource::new()?,
            db.clone(),
        ))),
        clock: clock.clone(),
        probe: Arc::new(TcpProbe),
        events: Arc::new(TauriEvents::new(app.handle().clone(), status.clone())),
        judge: Arc::new(SavedJudge(db.clone())),
        flights: Arc::new(Polite::new(GoogleFlights::new()?)),
    }));
    let scheduler_clock = clock.clone();
    let scheduler = background::spawn(
        app.handle(),
        watch.clone(),
        db.clone(),
        status.clone(),
        move || scheduler_clock.now_ms(),
    );
    app.manage(SchedulerHandle(Mutex::new(Some(scheduler))));
    app.manage(status.clone());
    app.manage(AppState::new(watch, db, status, clock));
    tray::build(app)?;
    if !std::env::args().any(|a| a == HIDDEN_ARG) {
        tray::show_main_window(app.handle());
    }
    Ok(())
}

pub fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        // First: a second launch focuses this one instead of starting another scheduler on the same database.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main_window(app)
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        // Size and position only: whether the window shows is decided by `--hidden` and the tray, never restored.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::all()
                        & !tauri_plugin_window_state::StateFlags::VISIBLE,
                )
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![HIDDEN_ARG]),
        ))
        .setup(|app| compose(app))
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let close_to_tray = window
                    .try_state::<AppState>()
                    .and_then(|s| s.db.settings().ok())
                    .is_none_or(|s| s.close_to_tray);
                if close_to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    tray::quit_gracefully(window.app_handle());
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            items::list_items,
            items::get_item,
            items::preview_link,
            items::add_item,
            items::add_offer,
            items::drop_offer,
            items::manual_searches,
            items::open_manual_search,
            items::set_offer_price,
            items::set_offer_shipping,
            items::find_offers,
            items::accept_candidate,
            items::reject_candidate,
            items::check_now,
            items::set_paused,
            items::archive_item,
            items::mark_bought,
            items::update_rules,
            alerts::list_alerts,
            alerts::mark_alerts_seen,
            stores::list_stores,
            stores::retry_store,
            stores::pause_store,
            flights::list_flights,
            flights::add_flight,
            flights::get_flight,
            flights::archive_flight,
            settings::get_settings,
            settings::update_settings,
            settings::connect_telegram,
            settings::find_telegram_chat,
            settings::disconnect_telegram,
            settings::list_judge_models,
            settings::enable_judge,
            settings::disable_judge,
            settings::send_test_notification,
            settings::get_diagnostics,
            settings::clear_image_cache,
            settings::export_backup,
            settings::export_history_csv,
            settings::import_backup,
            settings::reset_app_data,
            settings::restart_app,
            settings::product_image,
            pages::open_page,
            pages::open_author_page,
            update::check_update,
            update::open_update_page,
            update::install_update,
        ])
        .run(tauri::generate_context!())
}
